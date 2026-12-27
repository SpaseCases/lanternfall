// Round 4: the graphics quality levels only ever add detail from Low to High.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AS_DETAIL, DEFAULT_QUALITY, isQuality, LIGHT_PICKS, mixQuality, PLANT_FIELDS, PLANT_PICKS, QUALITIES, QUALITY, SHADOW_PICKS, type Picks, type QualityDef } from '../src/render/quality.ts';
import { AutoQuality } from '../src/render/autoQuality.ts';
import { defaultSettings, loadSettings, saveSettings } from '../src/core/settings.ts';

test('quality levels add detail from low to high', () => {
  const [low, medium, high] = QUALITIES.map((q) => QUALITY[q]!);
  for (const [a, b] of [[low!, medium!], [medium!, high!]] as const) {
    assert.ok(a.grass <= b.grass && a.flowers <= b.flowers && a.farTrees <= b.farTrees && a.townProps <= b.townProps && a.shadowMap <= b.shadowMap);
    assert.ok(Number(a.ferns) <= Number(b.ferns) && Number(a.floor) <= Number(b.floor) && Number(a.wind) <= Number(b.wind) && Number(a.liteCrowns) >= Number(b.liteCrowns) && a.lights <= b.lights);
  }
  assert.equal(high!.grass, 1);
  assert.equal(low!.grass, 0);
  // 11a: Low draws as it did before the air effects; only High has the two costly ones.
  assert.equal(low!.air, null);
  assert.ok(medium!.air && !medium!.air.mirror && !medium!.air.shafts);
  assert.ok(high!.air && Object.values(high!.air).every(Boolean));
});

test('saved quality values are checked', () => {
  assert.ok(isQuality(DEFAULT_QUALITY));
  assert.ok(!isQuality('ultra'));
  assert.ok(!isQuality(undefined));
});

// 22: shadows, grass and trees, and light effects beside Detail.
test('each setting beside Detail changes only its own part', () => {
  const own: Record<keyof Picks, string[]> = { shadows: ['shadowMap'], plants: [...PLANT_FIELDS], lights: ['lights', 'air'] };
  for (const detail of QUALITIES) {
    assert.deepEqual(mixQuality(detail, AS_DETAIL), QUALITY[detail]);
    for (const shadows of SHADOW_PICKS) for (const plants of PLANT_PICKS) for (const lights of LIGHT_PICKS) {
      const picks: Picks = { shadows, plants, lights };
      const mix = mixQuality(detail, picks);
      const wanted = { ...QUALITY[detail] } as Record<string, unknown>;
      for (const part of ['shadows', 'plants', 'lights'] as const) {
        const p = picks[part];
        if (p === 'detail') continue;
        for (const f of own[part]) wanted[f] = p === 'off' ? (f === 'air' ? null : 0) : QUALITY[p][f as keyof QualityDef];
      }
      assert.deepEqual(mix, wanted);
    }
  }
  // Mixing never writes into the levels themselves.
  assert.equal(QUALITY.low.shadowMap, 1024);
});

test('a part the player set stays put while Auto steps down', () => {
  const picks: Picks = { shadows: 'high', plants: 'detail', lights: 'off' };
  const auto = new AutoQuality('high');
  const before = mixQuality(auto.level, picks);
  for (let t = 0; t < 60 && auto.level === 'high'; t += 0.04) auto.frame(0.04, true, true);
  assert.equal(auto.level, 'medium');
  const after = mixQuality(auto.level, picks);
  assert.equal(after.shadowMap, before.shadowMap);
  assert.equal(after.air, null);
  assert.equal(after.grass, QUALITY.medium.grass);
});

test('the settings are remembered, and older or odd ones follow Detail', () => {
  const kept = new Map<string, string>();
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } });
  try {
    saveSettings({ ...defaultSettings(), shadows: 'off', plants: 'low', lights: 'high' });
    const s = loadSettings();
    assert.deepEqual([s.shadows, s.plants, s.lights], ['off', 'low', 'high']);
    const key = [...kept.keys()][0]!;
    kept.set(key, JSON.stringify({ quality: 'low', autoAt: 'low', plants: 'off', lights: 'low' }));
    const old = loadSettings();
    assert.deepEqual(mixQuality('low', old), QUALITY.low);
    assert.equal(old.quality, 'low');
  } finally {
    if (had) Object.defineProperty(globalThis, 'localStorage', had);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});
