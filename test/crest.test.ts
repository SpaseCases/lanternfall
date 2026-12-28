// 9j: the crest's drawing, and that flags, walls and every shield-bearer's shield show it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import * as THREE from 'three';
import { chosenInAddress, crestFromText, crestText } from '../src/game/newTown.ts';
import { MODELS, type ModelName } from '../src/render/city/buildings.ts';
import { ASPECT, drawCrest, symbolAt } from '../src/render/crestArt.ts';
import { wallModels } from '../src/render/city/wallLooks.ts';
import { readCrowdFile, townsOwn } from '../src/render/crowd.ts';
import { gearGeometry } from '../src/render/general/gearMesh.ts';
import { armsAttribute, armsGeometry, dyed, wearCrest, wornCrest } from '../src/render/heraldry.ts';
import { smoothGeometry } from '../src/render/props.ts';
import { ownShieldArms, SHIELD_AT } from '../src/render/shieldArms.ts';
import { FLAG_CUTS, HOUSE_CREST, NOBLE_IDS, PATTERNS, SYMBOLS } from '../src/sim/noble.ts';
import { shieldFrame } from '../tools/people/army/weapons.ts';
import { readUnit } from '../tools/unitFile.ts';

test('9j: every symbol is a fair size, inside its square, and no two crests of a house look alike', () => {
  for (const k of SYMBOLS) {
    let n = 0;
    for (let i = 0; i < 60; i++) for (let j = 0; j < 60; j++) if (symbolAt(k, (i + 0.5) / 60 - 0.5, (j + 0.5) / 60 - 0.5)) n++;
    assert.ok(n > 360 && n < 2700, `${k}: ${n} of 3600`);
    for (let i = -60; i <= 60; i++) for (const e of [-0.52, 0.52]) assert.ok(!symbolAt(k, e, i / 100) && !symbolAt(k, i / 100, e), `${k} runs out of its square`);
  }
  const seen = new Set<string>();
  for (const pattern of PATTERNS) for (const symbol of SYMBOLS) seen.add(Buffer.from(drawCrest({ ...HOUSE_CREST.royal, pattern, symbol }, 'shield', 32).data).toString('base64'));
  assert.equal(seen.size, PATTERNS.length * SYMBOLS.length);
});

test('9j: a crest goes through the address and back', () => {
  for (const id of NOBLE_IDS) assert.deepEqual(crestFromText(crestText(HOUSE_CREST[id]), 'royal'), HOUSE_CREST[id]);
  assert.equal(chosenInAddress(new URLSearchParams('seed=4')), null);
  assert.deepEqual(chosenInAddress(new URLSearchParams('clan=river')), { house: 'river', crest: HOUSE_CREST.river });
});

const shown = (g: THREE.BufferGeometry): number => {
  const a = g.getAttribute('arms');
  let n = 0;
  if (a) for (let i = 0; i < a.count; i++) if (a.getZ(i) > 0) {
    n++;
    assert.ok(a.getX(i) > -0.12 && a.getX(i) < 1.12, `off the drawing: ${a.getX(i)}`);
  }
  return n;
};

test('9j: the flags are cut as the crest says, within their old size, and the town flies it', () => {
  const was = wornCrest();
  const flying = (Object.keys(MODELS) as ModelName[]).filter((k) => MODELS[k].parts.some((p) => p.arms));
  assert.ok(flying.length >= 12, flying.join());
  for (const cut of FLAG_CUTS) {
    wearCrest({ ...HOUSE_CREST.royal, cut });
    for (const k of flying) for (const p of MODELS[k].parts) if (p.arms) {
      const g = smoothGeometry([p]);
      assert.ok(shown(g) > 0, `${k} ${p.arms}`);
      for (const v of g.getAttribute('position').array) assert.ok(Number.isFinite(v));
      if (p.arms !== 'flag' || p.ry || p.rx || p.rz) continue;
      g.computeBoundingBox();
      const b = g.boundingBox!;
      assert.ok(b.min.x > p.x - p.w / 2 - 1e-3 && b.max.x < p.x + p.w / 2 + 1e-3 && b.min.y > p.y - 1e-3 && b.max.y < p.y + p.h + 1e-3, `${k} ${cut}`);
    }
  }
  wearCrest(was);
});

test('9j: the shield frame is the bake’s, and every shield-bearer (and nobody else) shows the crest', () => {
  const f = shieldFrame(0.8, 0.074);
  for (const k of ['o', 'x', 'y', 'z'] as const) SHIELD_AT[k].forEach((v, i) => assert.ok(Math.abs(v - f[k][i]!) < 1e-5, k));
  const bones = new THREE.DataTexture();
  for (const file of readdirSync('public/units').filter((n) => /^(knight|raider|lancer|general|villager).*\.bin$/.test(n))) {
    const b = readUnit(`public/units/${file}`);
    const n = shown(readCrowdFile(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, bones, townsOwn(file)).geometry);
    const bears = /bearer/.test(file) || /^(knight|lancer)/.test(file) && !file.includes('archer') || /^general(-rider|-rider-lance)?\.bin$/.test(file); // 11: a bearer's flag shows it
    assert.equal(n > 15, bears, `${file}: ${n} corners`);
  }
  assert.ok(ownShieldArms(gearGeometry('shield')) > 60);
});

test('9j: no flag or shield in the town stretches the crest', () => {
  const was = wornCrest();
  for (const cut of FLAG_CUTS) {
    wearCrest({ ...HOUSE_CREST.royal, cut });
    for (const k of Object.keys(MODELS) as ModelName[]) for (const p of MODELS[k].parts) if (p.arms === 'flag' || p.arms === 'shield') {
      const g = armsGeometry(p);
      armsAttribute(g, p);
      const pos = g.getAttribute('position'), a = g.getAttribute('arms');
      const on = [...Array(pos.count).keys()].filter((i) => a.getZ(i) > 0 && pos.getZ(i) > 0);
      const span = (f: (i: number) => number): number => Math.max(...on.map(f)) - Math.min(...on.map(f));
      const across = span((i) => a.getX(i)) / span((i) => pos.getX(i)), down = span((i) => a.getY(i)) / span((i) => pos.getY(i));
      assert.ok(Math.abs((across * ASPECT[p.arms]) / down - 1) < 1e-3, `${k} ${p.arms} ${cut}: ${(across * ASPECT[p.arms]) / down}`);
    }
  }
  wearCrest(was);
});

test('9j: the painted walls and towers wear the crest’s dyes, roofs and torn edges too', () => {
  const was = wornCrest();
  wearCrest({ ...HOUSE_CREST.royal, field: 'teal', charge: 'orange' });
  const looks = wallModels('A', 'B');
  for (const k of ['palisadeSpanA', 'palisadeSpanB', 'palisadePier', 'towerTimber', 'towerLookout']) {
    const parts = looks[k]!.parts;
    assert.ok(parts.some((p) => dyed(p.c) !== p.c), k);
    for (const p of parts) {
      const c = dyed(p.c), [r, g, b] = [(c >> 16) & 255, (c >> 8) & 255, c & 255];
      assert.ok(!(r > 70 && g < r * 0.4 && b < r * 0.4 && c === p.c), `${k} is still red: ${c.toString(16)}`);
    }
  }
  wearCrest(was);
});
