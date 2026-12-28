// M10: a saved town comes back the same and plays on the same; a save that can't be opened says why;
// and the town saves itself when it should.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAutosave } from '../src/game/autosave.ts';
import { rulesInAddress } from '../src/game/newTown.ts';
import { cardOf, cleanName, fileName, NAME_MAX, NewerTown, openTown, packTown, readTownFile, refusal, TOWN_SHAPE, townFile, type Fits, type TownCard } from '../src/game/saves.ts';
import { packPaths, pathsOf, treadPaths, unpackPaths } from '../src/render/paths.ts';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { DAY_TICKS, DAYS_PER_SEASON, SIM_VERSION } from '../src/sim/config.ts';
import { tickAt } from '../src/sim/clock.ts';
import { hashState } from '../src/sim/hash.ts';
import { terrainHeight, useValley } from '../src/sim/land.ts';
import { OLDEST, OldSaveError } from '../src/sim/migrate.ts';
import { HOUSE_CREST } from '../src/sim/noble.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import type { SimState } from '../src/sim/types.ts';
import { valleyFor } from '../src/sim/valley.ts';

const live = (s: SimState, ticks: number): void => {
  for (let i = 0; i < ticks; i++) {
    step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
    treadPaths(s);
  }
};

test('M10: save, load: the same state hash and worn paths, and the same game two days on', () => {
  const a = createState(7, { level: 'hard', townEvents: false, noble: 'river', crest: HOUSE_CREST.royal });
  live(a, 2 * DAY_TICKS);
  const text = packTown(a);
  const { state: b, paths } = openTown(text);
  unpackPaths(b, paths);
  assert.equal(hashState(b), hashState(a));
  assert.ok(packPaths(pathsOf(a)).length > 20, 'no paths were worn');
  assert.deepEqual(packPaths(pathsOf(b)), packPaths(pathsOf(a)));
  assert.equal(packTown(b), text);
  assert.deepEqual([b.level, b.town.on, b.noble.id, b.noble.crest], ['hard', false, 'river', HOUSE_CREST.royal]);
  live(a, 2 * DAY_TICKS);
  live(b, 2 * DAY_TICKS);
  assert.equal(hashState(b), hashState(a));
});

test('M10: an old, newer or damaged save is refused with its reason', () => {
  const s = createState(1);
  const as = (version: number): string => JSON.stringify({ state: { ...s, version }, paths: [] });
  assert.throws(() => openTown(as(OLDEST - 1)), (e: unknown) => e instanceof OldSaveError && /older version/.test(e.message));
  assert.throws(() => openTown(as(SIM_VERSION + 1)), /newer version/);
  for (const bad of ['', '{', 'null', '{}', packTown(s).slice(0, 5000)]) assert.throws(() => openTown(bad), Error);
  assert.match(refusal(OLDEST - 1)!, /older version/);
  assert.match(refusal(SIM_VERSION + 1)!, /newer version/);
  assert.equal(refusal(SIM_VERSION), null);
});

test('15: towns from the 0.9 beta (version 44) are refused with their reason (allowed until 1.0): their general has no bow and nobody sells one now', () => {
  assert.equal(OLDEST, 45);
  assert.match(refusal(44)!, /older version/);
  assert.equal(refusal(45), null);
  assert.deepEqual(createState(1).general.owned, ['sword', 'bow']);
});

test('M10: a town’s card and name, and the address’s rules', () => {
  const s = createState(3, { level: 'easy', noble: 'highland' });
  const c = cardOf(s, 2, '  Stone   bridge ', 99);
  assert.deepEqual([c.slot, c.name, c.version, c.saved, c.house, c.level, c.day, c.season, c.year, c.seat, c.outcome], [2, 'Stone bridge', SIM_VERSION, 99, 'highland', 'easy', 1, 'spring', 1, 'camp', 'playing']);
  assert.ok(c.people > 0);
  assert.equal(cleanName('  '), 'Unnamed town');
  assert.equal(cleanName('x'.repeat(90)).length, NAME_MAX);
  assert.deepEqual(rulesInAddress(new URLSearchParams('level=hard&events=off')), { level: 'hard', townEvents: false });
  assert.deepEqual(rulesInAddress(new URLSearchParams('level=silly')), { level: 'normal', townEvents: true });
});

test('M10: a town saves itself when founded, each season and at its end, and says once if it can’t', async () => {
  const s = createState(1);
  const kept: TownCard[] = [];
  let town: SimState | null = s;
  let full = false;
  let told = 0;
  const make = (opened: boolean): ReturnType<typeof createAutosave> =>
    createAutosave({ slot: 1, name: 'A', opened, town: () => town, write: (c) => (full ? Promise.reject(new Error('full')) : (kept.push(c), Promise.resolve())), failed: () => told++ });
  const a = make(false);
  a.frame();
  a.frame();
  assert.equal(kept.length, 1, 'once when founded');
  s.tick = tickAt(DAYS_PER_SEASON - 1, 23);
  a.frame();
  assert.equal(kept.length, 1, 'not within a season');
  s.tick = tickAt(DAYS_PER_SEASON, 1);
  a.frame();
  a.frame();
  assert.deepEqual(kept.map((c) => c.season), ['spring', 'summer']);
  s.outcome = 'lost';
  a.frame();
  assert.equal(kept.at(-1)!.outcome, 'lost');
  assert.equal(await a.save(), true);
  make(true).frame();
  assert.equal(kept.length, 4, 'an opened town waits for the next season');
  full = true;
  assert.equal(await a.save(), false);
  assert.equal(await a.save(), false);
  assert.equal(told, 1);
  town = null; // a check's town
  a.frame();
  assert.equal(await a.save(), false);
  assert.equal(told, 1);
});

test('17: an opened town stands on its own land, set before the world is built', () => {
  const at = [[40, 60], [300, 90], [220, 400], [500, 500]] as const;
  const heights = (): number[] => at.map(([x, z]) => terrainHeight(x, z));
  const text = packTown(createState(7));
  const own = heights();
  useValley(null); // a page that has only just loaded
  const { state } = openTown(text);
  assert.notDeepEqual(heights(), own, 'opening a town alone doesn\'t set its land');
  useValley(valleyFor(state.seed));
  assert.deepEqual(heights(), own);
  // main.ts needs a browser, so its order is read from its text.
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  const set = main.indexOf('if (opened) useValley(valleyFor(state.seed));');
  assert.ok(set > 0 && set < main.indexOf('createWorld(canvas)'), 'main.ts builds the world before an opened town\'s land is set');
});

/** A slot as two tabs share it: the same rule the store runs inside its transaction. */
function slotStore() {
  const kept: { card?: TownCard; text?: string; writes: number } = { writes: 0 };
  return {
    kept,
    write: async (card: TownCard, text: string, fits: Fits): Promise<void> => {
      if (!fits(kept.card)) throw new NewerTown(kept.card);
      kept.card = card;
      kept.text = text;
      kept.writes++;
    },
    read: async (): Promise<TownCard | undefined> => kept.card,
  };
}

test('26: an older tab is refused and writes nothing, and a town deleted elsewhere stays deleted', async (t) => {
  let now = 1000;
  t.mock.method(Date, 'now', () => ++now);
  const store = slotStore();
  const told: (TownCard | undefined)[] = [];
  const tab = (town: SimState, saved?: number) => createAutosave({
    slot: 0, name: 'A', opened: saved !== undefined, saved, town: () => town,
    write: store.write, read: store.read, failed: () => assert.fail('not a storage failure'), newer: (k) => told.push(k),
  });
  const first = createState(1);
  const a = tab(first);
  assert.equal(await a.save(), true);
  const second = openTown(store.kept.text!).state;
  const b = tab(second, store.kept.card!.saved);
  assert.equal(await b.save(true), true, 'a tab that changed nothing writes nothing');
  assert.equal(store.kept.writes, 1);
  second.tick = tickAt(4, 12);
  assert.equal(await b.save(), true);
  const text = store.kept.text;
  await a.check();
  assert.equal(told.length, 1, 'told when looked at again');
  assert.equal(await a.save(), false);
  a.frame();
  assert.deepEqual([store.kept.text, store.kept.writes, told.at(-1)!.day], [text, 2, 5]);
  store.kept.card = store.kept.text = undefined; // deleted in another tab
  assert.equal(await b.save(), false);
  assert.equal(store.kept.card, undefined);
  assert.equal(told.at(-1), undefined);
  assert.equal(await b.moveTo(1, 'A (copy)'), true, 'an empty place takes it');
  assert.equal((store.kept.card as TownCard | undefined)?.slot, 1);
});

test('26: two saves under way in one tab do not refuse each other', async () => {
  const store = slotStore();
  const a = createAutosave({ slot: 0, name: 'A', opened: false, town: () => createState(1), write: store.write, failed: () => {}, newer: () => assert.fail('its own write') });
  assert.deepEqual(await Promise.all([a.save(), a.save()]), [true, true]);
});

test('26: a town written to a file opens to the same state hash, paths and all', () => {
  const a = createState(7, { noble: 'river' });
  live(a, DAY_TICKS);
  const file = readTownFile(townFile('Stone "bridge"', packTown(a)));
  assert.equal(file.name, 'Stone "bridge"');
  const { state, paths } = openTown(file.text);
  unpackPaths(state, paths);
  assert.equal(hashState(state), hashState(a));
  assert.deepEqual(packPaths(pathsOf(state)), packPaths(pathsOf(a)));
  assert.equal(fileName('Stone "bridge"'), 'Stone-bridge.json');
  assert.equal(fileName('../..'), 'town.json');
});

test('26: a damaged, foreign, too old, too new or huge file is refused in plain words', () => {
  const s = createState(1);
  const good = townFile('A', packTown(s));
  const as = (change: object): string => JSON.stringify({ ...JSON.parse(good), state: { ...s, ...change } });
  assert.throws(() => readTownFile(good.slice(0, 5000)), /damaged/);
  for (const not of ['', 'hello', '{}', '[1]', packTown(s), '{"game":"lanternfall"}']) assert.throws(() => readTownFile(not), /no Lanternfall town/);
  assert.throws(() => readTownFile(as({ version: OLDEST - 1 })), /older version/);
  assert.throws(() => readTownFile(as({ version: SIM_VERSION + 1 })), /newer version/);
  for (const bad of [{ units: 3 }, { units: [null] }, { general: null }, { level: 'brutal' }, { noble: { id: '<b>', crest: {} } }, { wood: 'lots' }])
    assert.throws(() => readTownFile(as(bad)), /damaged/);
  assert.throws(() => readTownFile(' '.repeat(8_000_001)), /too big/);
});

test('26: the list of what a town is made of names every part of the state', () => {
  const s = createState(1) as unknown as Record<string, unknown>;
  assert.deepEqual(Object.values(TOWN_SHAPE).flat().sort(), Object.keys(s).sort());
});
