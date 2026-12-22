// 7b: the asset viewer's model list holds every model, so a new one can't be forgotten.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAST } from '../tools/bake/cast.ts';
import { GEAR_KINDS } from '../tools/bake/gear.ts';
import { MODELS } from '../src/render/city/buildings.ts';
import { GOODS } from '../src/render/haulModels.ts';
import { MODELS as YARD } from '../src/render/city/townProps.ts';
import fs from 'node:fs';
import { ANIMALS, CATALOG, closestIds, findEntry, HOLDS, PEOPLE, VILLAGERS } from '../src/dev/catalog.ts';

test('catalog: every building, yard prop, gear kind, person and weapon set is listed once', () => {
  const ids = CATALOG.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate ids');
  for (const k of Object.keys(MODELS)) assert.ok(findEntry(k), `building ${k}`);
  for (const k of Object.keys(YARD)) assert.ok(findEntry(`prop:${k}`), `prop ${k}`);
  for (const g of GOODS) for (const k of ['crate', 'cart']) assert.ok(findEntry(`haul:${k}-${g}`), `${k} of ${g}`);
  for (const k of GEAR_KINDS) assert.ok(findEntry(`gear:${k}`), `gear ${k}`);
  assert.deepEqual([...PEOPLE].sort(), CAST.map((c) => c.name).sort(), 'PEOPLE must match CAST');
  for (const n of [...PEOPLE, ...VILLAGERS]) assert.ok(findEntry(`unit:${n}`), `person ${n}`);
  for (const w of ['sword', 'axe', 'bow']) assert.ok(findEntry(`fp:${w}`), `general ${w}`);
  // 7g: every baked animal file is listed.
  for (const n of ANIMALS) assert.ok(findEntry(`animal:${n}`), `animal ${n}`);
  const baked = fs.readdirSync('public/units').filter((f) => /^horse/.test(f)).map((f) => f.replace(/\.bin$/, ''));
  for (const n of baked) assert.ok((ANIMALS as readonly string[]).includes(n), `animal file ${n} not in ANIMALS`);
  assert.ok(CATALOG.filter((e) => e.group === 'nature').length >= 15);
});

test('catalog: every part-built entry builds parts, and gear is shown on someone who carries it', () => {
  for (const e of CATALOG) {
    const s = e.build();
    if (s.kind === 'parts') assert.ok(s.pieces.some((p) => p.parts.length > 0), e.id);
    if (s.kind === 'gear' && s.gear === 'hatchet') assert.ok(VILLAGERS.includes(s.on), `${e.id} on ${s.on}`); // the villagers' own bake
    else if (s.kind === 'gear' && s.gear !== 'helm') {
      const c = CAST.find((x) => x.name === s.on);
      assert.ok(c?.gear.some((g) => g.kind === s.gear), `${e.id} on ${s.on}`);
    }
  }
});

test('catalog: a mistyped id finds the right one first', () => {
  assert.equal(closestIds('towr')[0], 'tower');
  assert.equal(closestIds('knigt')[0], 'unit:knight');
});

test('catalog: HOLDS (the socket viewer) matches what CAST holds', () => {
  for (const c of CAST) assert.deepEqual(HOLDS[c.name as keyof typeof HOLDS], c.gear.map((g) => ({ kind: g.kind, joint: g.joint })), c.name);
});
