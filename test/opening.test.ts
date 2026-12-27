// 27: the opening: when it plays by itself, its pictures, and the light of the first morning.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hourOf } from '../src/sim/clock.ts';
import { DAY_TICKS } from '../src/sim/config.ts';
import { layerSvg, PICTURES } from '../src/ui/openingArt.ts';
import { BRIGHT, lightHour, opensWithStory, STAYS, TRUE_BY } from '../src/ui/openingPlan.ts';

test('27: it plays before the first town only, and never twice by itself', () => {
  assert.equal(opensWithStory(0, null), true);
  assert.equal(opensWithStory(0, '1'), false);
  assert.equal(opensWithStory(2, null), false);
  assert.equal(opensWithStory(null, null), false, 'a browser that keeps nothing would show it every time');
});

test('27: the first morning starts bright and meets the clock without a jump', () => {
  assert.equal(lightHour(0), BRIGHT);
  let last = lightHour(0);
  for (let t = 1; t < DAY_TICKS; t += 1) {
    const h = lightHour(t);
    if (hourOf(t) < hourOf(t - 1)) { last = h; continue; } // midnight
    assert.ok(h >= last && h - last < 0.02, `tick ${t}: ${last} to ${h}`);
    if (hourOf(t) >= TRUE_BY) assert.equal(h, hourOf(t));
    last = h;
  }
  for (let t = DAY_TICKS; t < DAY_TICKS * 3; t += 97) assert.equal(lightHour(t), hourOf(t));
});

test('27: six pictures, about half a minute, and no edge shows where a layer slides', () => {
  assert.equal(PICTURES.length, 6);
  assert.ok(PICTURES.length * STAYS >= 25 && PICTURES.length * STAYS <= 35);
  for (const p of PICTURES) {
    assert.ok(p.words.length > 0 && p.words.length < 60);
    for (const [at] of p.cues) assert.ok(at < STAYS);
    for (const l of p.layers) {
      const svg = layerSvg(l);
      assert.ok(!/NaN|undefined/.test(svg));
      const [x, , w] = l.box, dx = l.from?.[0] ?? 0;
      if (w >= 1600) assert.ok(Math.max(x, x + dx) <= 0 && Math.min(x + w, x + w + dx) >= 1600, `${p.words} ${l.box}`);
    }
  }
  assert.ok(PICTURES.at(-1)!.flag, 'the last one has your flag');
});
