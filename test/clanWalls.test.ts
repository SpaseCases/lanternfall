// 7m: the clans' walls: every look is used, no two clans build alike, a clan's walls, towers and
// gates all change together, and nothing in any look clips (test/clip.test.ts checks the default's).
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { BRAZIER_LIFT, MODELS } from '../src/render/city/buildings.ts';
import { CLAN_IDS, CLANS, DEFAULT_CLAN, isClan, wearClan, type ClanId } from '../src/render/city/clanWalls.ts';
import { WALL_MODELS } from '../src/render/city/wallLooks.ts';
import { problemsOf, sets } from '../tools/clip-check.ts';

after(() => wearClan(DEFAULT_CLAN));

test('six clans, no two alike, every look used twice', () => {
  assert.equal(CLAN_IDS.length, 6);
  assert.equal(new Set(CLAN_IDS.map((k) => CLANS[k].stone + CLANS[k].log)).size, 6);
  for (const part of ['stone', 'log'] as const) for (const look of ['A', 'B', 'C']) assert.equal(CLAN_IDS.filter((k) => CLANS[k][part] === look).length, 2, `${part} ${look}`);
  assert.ok(isClan('frontier') && !isClan('toString') && !isClan(null));
});

test('a clan brings its own walls, towers and gate colours, and going back leaves nothing behind', () => {
  const look = (): string => JSON.stringify([...WALL_MODELS, 'gate', 'gateTimber', 'gateLeavesShut', 'gateLeavesOpen'].map((k) => MODELS[k as keyof typeof MODELS].parts));
  const first = look();
  const seen = new Set<string>();
  for (const k of CLAN_IDS) {
    wearClan(k);
    seen.add(look());
    for (const m of WALL_MODELS) assert.ok(MODELS[m].parts.length > (m.startsWith('wallPier') ? 1 : 3), `${k} ${m}`);
  }
  assert.equal(seen.size, 6);
  wearClan(DEFAULT_CLAN);
  assert.equal(look(), first);
});

// These two and the default cover all six looks.
for (const k of ['bastion', 'merchant'] as ClanId[]) {
  test(`nothing clips in the ${k} clan's walls, towers and gates`, () => {
    wearClan(k);
    assert.ok(BRAZIER_LIFT.towerTimber! > 6);
    const mine = Object.entries(sets()).filter(([id]) => /wall|palisade|tower|gate|stone run/i.test(id));
    assert.ok(mine.length > 20);
    assert.deepEqual(mine.flatMap(([id, parts]) => (problemsOf(id, parts).length ? [`${id}: node tools/clip-check.ts "${id}" --clan=${k}`] : [])), []);
  });
}
