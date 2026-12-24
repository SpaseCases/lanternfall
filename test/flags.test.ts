// 11: flags: they wave as the weather blows, the shaders' sums are the TypeScript ones, a crest a few
// pixels high keeps its two dyes, and a squad's bearer carries the crest near and far.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BANNER_AT } from '../src/render/bearerFlag.ts';
import { CLOTH_GLSL, clothSwing, flag, FLAG_GLSL, flagAt, WAVE_GLSL } from '../src/render/city/moving.ts';
import { setBreeze, tickWind, windOf, windUniforms } from '../src/render/city/wind.ts';
import { ASPECT, crestSizes, SMALL } from '../src/render/crestArt.ts';
import { readCrowdFile } from '../src/render/crowd.ts';
import { DYES, HOUSE_CREST, NOBLE_IDS } from '../src/sim/noble.ts';
import { skyAt } from '../src/sim/weather.ts';
import { testTown } from '../src/sim/town.ts';
import { gripFrame } from '../tools/people/army/hand.ts';
import { HOLD } from '../tools/people/army/weapons.ts';
import { readUnit } from '../tools/unitFile.ts';

test('11: the shaders wave cloth by the same sums as flagAt and clothSwing', () => {
  // The GLSL is plain enough to run as JavaScript once its types are gone.
  const js = [WAVE_GLSL, CLOTH_GLSL, FLAG_GLSL].join('\n').replace(/(vec3|float) (\w+)\(([^)]*)\) \{/g, (_, _t, name: string, args: string) => `function ${name}(${args.replace(/\b(float|bool) /g, '')}) {`).replace(/\bfloat /g, 'let ');
  const run = new Function('sin', 'sqrt', 'min', 'vec3', `${js}; return { flagAt, clothSwing };`)(Math.sin, Math.sqrt, Math.min, (...a: number[]) => a) as { flagAt: typeof flagAt; clothSwing: typeof clothSwing };
  for (let i = 0; i < 200; i++) {
    const [s, w, y, t, g] = [(i % 10) / 8, 1.3 + (i % 3), i * 0.07, i * 1.7, (i % 6) / 5] as const;
    flagAt(s, w, y, t, g).forEach((v, k) => assert.ok(Math.abs(v - run.flagAt(s, w, y, t, g)[k]!) < 1e-9));
    assert.ok(Math.abs(clothSwing(t, g) - run.clothSwing(t, g)) < 1e-9);
    assert.ok(Math.abs(clothSwing(t, g)) <= 1 + 1e-9, 'hung cloth swings further than its model says');
  }
});

test('11: a flag stays on its pole, moves most at its free end, and far more in a storm; it never stretches', () => {
  const swing = (s: number, g: number): number => Math.max(...Array.from({ length: 400 }, (_, i) => Math.abs(flagAt(s, 1, 0, i * 0.05, g)[2])));
  assert.equal(swing(0, 1), 0);
  assert.ok(swing(1, 0) > swing(0.4, 0) && swing(1, 1) > swing(1, 0) * 1.6);
  for (const g of [0, 0.5, 1]) for (let t = 0; t < 12; t += 0.4) {
    let long = 0;
    const at = (s: number): number[] => { const o = flagAt(s, 1, 0, t, g); return [s + o[0], o[1], o[2]]; };
    for (let i = 0; i < 40; i++) long += Math.hypot(...at((i + 1) / 40).map((v, k) => v - at(i / 40)[k]!));
    assert.ok(long > 0.8 && long < 1.15, `${long.toFixed(2)} m of a metre's cloth in a wind of ${g}`);
  }
  for (const p of [...flag(0, 5, 0, 0.62, 0.38), ...flag(0, 5, 0, 1.15, 0.86), ...flag(0, 5, 0, 1.65, 1.05)]) assert.ok(Math.abs(p.w / p.h - ASPECT.flag) < 1e-9);
});

test('11: the wind comes and goes without a jump when the weather changes', () => {
  const s = testTown(1), c = windUniforms.uCloth.value;
  const wind = (['clear', 'cloudy', 'snow', 'rain', 'storm', 'blizzard'] as const).map((w) => windOf(skyAt(s, w)));
  assert.ok(wind[0] === 0 && wind.every((v, i) => i === 0 || v >= wind[i - 1]!) && wind[4] === 1, wind.join());
  let t = 100;
  const run = (seconds: number): number => {
    const from = c[0];
    for (let i = 0; i < seconds * 60; i++) {
      const [was, hard] = [c[0], c[1]];
      tickWind((t += 1 / 60));
      assert.ok(c[0] >= was && c[0] - was < 0.25 && Math.abs(c[1] - hard) < 0.03, 'a jump');
    }
    return (c[0] - from) / seconds;
  };
  setBreeze(0);
  tickWind(t);
  const calm = run(10);
  setBreeze(1);
  run(10);
  assert.ok(c[1] > 0.7);
  assert.ok(run(10) > calm * 2.5);
  setBreeze(0);
  run(12);
  assert.ok(c[1] < 0.01);
});

test('11: a crest drawn small is clean dyes, both of them, down to 8 pixels', () => {
  for (const id of NOBLE_IDS) for (const on of ['flag', 'shield'] as const) {
    const c = HOUSE_CREST[id], sizes = crestSizes(c, on, 128);
    assert.deepEqual([sizes.at(-1)!.width, sizes.at(-1)!.height], [1, 1]);
    for (const d of sizes) {
      if (d.height > SMALL || d.height < 8) continue;
      const seen = new Set<string>();
      for (let i = 0; i < d.data.length; i += 4) seen.add(`#${[0, 1, 2].map((k) => d.data[i + k]!.toString(16).padStart(2, '0')).join('')}`);
      assert.deepEqual([...seen].sort(), [DYES[c.field], DYES[c.charge]].map((q) => q.toLowerCase()).sort(), `${id} ${on} ${d.height}`);
    }
  }
});

test('11: the squad bearer flies the crest near and far, held in one hand', () => {
  const f = gripFrame(-1, HOLD.banner);
  for (const k of ['o', 'x', 'y', 'z'] as const) BANNER_AT[k].forEach((v, i) => assert.ok(Math.abs(v - f[k][i]!) < 1e-5, k));
  for (const file of ['', '-b', '-c'].flatMap((k) => [`knight-bearer${k}`, `knight-bearer${k}-far`])) {
    const b = readUnit(`public/units/${file}.bin`);
    const g = readCrowdFile(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, new THREE.DataTexture()).geometry;
    const [fly, arms, bone] = ['fly', 'arms', 'skinBone'].map((k) => g.getAttribute(k)) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
    const cloth = [...Array(fly.count).keys()].filter((i) => fly.getX(i) > 0);
    assert.ok(cloth.length > 200 && cloth.some((i) => arms.getZ(i) === 2), file);
    assert.equal(new Set(cloth.map((i) => bone.getX(i))).size, 1);
  }
});
