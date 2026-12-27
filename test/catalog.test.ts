// 7b: the asset viewer's model list holds every model, so a new one can't be forgotten.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARMY_FILES } from '../tools/people/army/files.ts';
import { fighterOf, KINDS, type Kind } from '../tools/people/army/clips.ts';
import { MODELS } from '../src/render/city/buildings.ts';
import { GOODS } from '../src/render/haulModels.ts';
import { MODELS as YARD } from '../src/render/city/townProps.ts';
import fs from 'node:fs';
import { ANIMALS, CATALOG, closestIds, findEntry, GEAR_ON, PEOPLE, RIDERS, VILLAGERS } from '../src/dev/catalog.ts';

test('catalog: every building, yard prop, gear kind, person and weapon set is listed once', () => {
  const ids = CATALOG.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate ids');
  for (const k of Object.keys(MODELS)) assert.ok(findEntry(k), `building ${k}`);
  for (const k of Object.keys(YARD)) assert.ok(findEntry(`prop:${k}`), `prop ${k}`);
  for (const k of ['ballista', 'catapult', 'bolt', 'stone']) assert.ok(findEntry(`engine:${k}`), `engine ${k}`);
  for (const g of GOODS) for (const k of ['crate', 'cart']) assert.ok(findEntry(`haul:${k}-${g}`), `${k} of ${g}`);
  const armed = Object.values(ARMY_FILES).flat();
  assert.deepEqual([...PEOPLE].sort(), armed.flatMap((n) => (n.startsWith('general') ? [n] : [n, `${n}-far`])).sort(), 'PEOPLE must match the army files');
  for (const n of [...PEOPLE, ...VILLAGERS]) assert.ok(findEntry(`unit:${n}`), `person ${n}`);
  for (const w of ['sword', 'axe', 'bow', 'hammer', 'rod', 'fish', 'deer', 'hatchet', 'logs']) assert.ok(findEntry(`fp:${w}`), `general ${w}`);
  // 7g: every baked animal file is listed.
  for (const n of ANIMALS) assert.ok(findEntry(`animal:${n}`), `animal ${n}`);
  for (const n of RIDERS) assert.ok(findEntry(`rider:${n}`), `rider ${n}`);
  assert.deepEqual(fs.readdirSync('public/units').filter((f) => /^(lancer|raider-rider|general-(rider|eyes|tack))/.test(f)).map((f) => f.replace(/\.bin$/, '')).sort(), [...RIDERS].sort(), 'RIDERS must match the baked riders');
  const baked = fs.readdirSync('public/units').filter((f) => /^horse/.test(f)).map((f) => f.replace(/\.bin$/, ''));
  for (const n of baked) assert.ok((ANIMALS as readonly string[]).includes(n), `animal file ${n} not in ANIMALS`);
  assert.ok(CATALOG.filter((e) => e.group === 'nature').length >= 15);
});

test('catalog: every part-built entry builds parts', () => {
  for (const e of CATALOG) {
    const s = e.build();
    if (s.kind === 'parts') assert.ok(s.pieces.some((p) => p.parts.length > 0), e.id);
  }
});

test('catalog: a mistyped id finds the right one first', () => {
  assert.equal(closestIds('towr')[0], 'tower');
  assert.equal(closestIds('knigt')[0], 'unit:knight');
});

test('catalog: everything the army carries is listed, on a body that carries it', () => {
  const bearers = new Map<string, string[]>();
  for (const kind of Object.keys(KINDS) as Kind[])
    KINDS[kind].forEach((k, i) => {
      const f = fighterOf(k), name = ARMY_FILES[kind][i]!;
      for (const g of [f.right, f.left, f.shield && `shield-${f.shield}`, f.quiver && 'quiver', f.quiver && 'arrow', kind === 'raiders' && 'torch']) if (g) bearers.set(g, [...(bearers.get(g) ?? []), name]);
    });
  for (const [g, who] of bearers) {
    assert.ok(findEntry(`gear:${g}`), `gear ${g} (on ${who.join(', ')})`);
    assert.ok(who.includes(GEAR_ON[g]!), `gear ${g} is shown on ${GEAR_ON[g]}, but ${who.join(', ')} carry it`);
  }
  for (const g of Object.keys(GEAR_ON)) assert.ok(bearers.has(g) || (g === 'hatchet' && VILLAGERS.includes(GEAR_ON[g]!)), `nobody carries ${g}`);
});
