// 16: what the HUD counts and shows, worked out from the state: people with no bed, and the general's weapon slots.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TABS, TOOLS } from '../src/data/tools.ts';
import { HOUSES } from '../src/data/houses.ts';
import { START, WEAPON_ORDER } from '../src/sim/config.ts';
import { homeless, housingCap, villagerCount } from '../src/sim/economy.ts';
import { giveGear } from '../src/sim/gear.ts';
import { addBuilding, addVillager, createState } from '../src/sim/state.ts';
import { slotKeys, slotOf } from '../src/ui/handWords.ts';
import { HINTS } from '../src/ui/hintWords.ts';

test('homeless: nobody while the main building has a bed for everyone, then one more for each villager past it', () => {
  const s = createState(3, { territory: false });
  assert.equal(villagerCount(s), START.villagers);
  assert.equal(homeless(s), 0, 'a new town sleeps in the main building');
  for (let i = 0; i < 3; i++) addVillager(s);
  assert.equal(homeless(s), 3);
});

test('homeless: a house gives beds once it is built, takes them away when it is lost, and empty beds count for nothing', () => {
  const s = createState(3, { territory: false });
  for (let i = 0; i < 3; i++) addVillager(s);
  const h = addBuilding(s, 'house', 40, 40);
  h.work = 5;
  assert.equal(homeless(s), 3, 'a house going up has no beds yet');
  h.work = 0;
  const room = housingCap(s) - START.villagers;
  assert.ok(room > 0);
  assert.equal(homeless(s), Math.max(0, 3 - room));
  for (const x of [44, 48, 52]) addBuilding(s, 'house', x, 40).work = 0;
  assert.equal(homeless(s), 0, 'never below nobody');
  s.buildings = s.buildings.filter((b) => b.kind !== 'house');
  assert.equal(homeless(s), 3, 'the houses are lost');
});

test('weapon slots: only what he owns has one, and each keeps its own number', () => {
  const g = createState(3).general;
  assert.deepEqual(WEAPON_ORDER.filter((w) => slotOf(g, w) !== 'none'), ['sword', 'bow']);
  assert.equal(slotKeys(g), '1, 4', 'the bow stays 4');
  assert.equal(slotOf(g, 'axe'), 'none');
});

test('weapon slots: a bought weapon gets its slot, gray where he can’t use it', () => {
  const s = createState(3);
  giveGear(s, 'axe');
  giveGear(s, 'lance');
  const g = s.general;
  assert.equal(slotKeys(g), '1, 3, 4, 6');
  assert.equal(slotOf(g, 'axe'), 'ready');
  assert.equal(slotOf(g, 'lance'), 'off', 'the lance is for the saddle');
  g.mounted = true;
  assert.equal(slotOf(g, 'axe'), 'off');
  assert.equal(slotOf(g, 'lance'), 'ready');
  assert.equal(slotOf(g, 'mace'), 'none', 'not his: no slot, on foot or in the saddle');
});

test('the build bar: every tool but Demolish is in one tab, and the hints name tabs that are there', () => {
  const all = TABS.flatMap((t) => t.tools);
  assert.equal(new Set(all).size, all.length);
  assert.deepEqual(TOOLS.filter((t) => !all.includes(t)), ['demolish']);
  assert.ok(TABS.some((t) => t.name === 'Food'));
  for (const h of HINTS) for (const [, name] of h.text(false).matchAll(/the (\w+) tab/g)) assert.ok(TABS.some((t) => t.name === name), `${h.id}: no ${name} tab`);
});

test('a ruler’s story is one sentence', () => {
  for (const h of Object.values(HOUSES)) assert.equal(h.story.match(/[.!?](\s|$)/g)?.length, 1, h.name);
});
