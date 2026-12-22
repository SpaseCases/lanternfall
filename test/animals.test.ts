// 7g: the baked animals. The committed files carry the six clip slots at 60 fps with ground speeds;
// a fresh bake (when the CC0 source is present) keeps planted hooves from sliding.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { FARM_BODIES } from '../src/data/farmAnimals.ts';
import { FISH_BODIES } from '../src/data/fish.ts';
import { coatFor, HORSE_COATS, horseBody } from '../src/data/horseCoats.ts';
import { ANIMALS, ANIMAL_CLIPS } from '../src/dev/catalog.ts';
import { ANIMAL_BAKES, bakeGlbAnimal, matsAt, RIDER_BAKES, slide, wholeStance, worstJump } from '../tools/bake/animals.ts';
import { COATS, paint } from '../tools/bake/coats.ts';
import { skinPositions } from '../tools/bake/crowdFile.ts';
import { readCrowd } from '../tools/weapon-preview.ts';

const header = (name: string): any => {
  const buf = fs.readFileSync(`public/units/${name}.bin`);
  return JSON.parse(buf.subarray(4, 4 + buf.readUInt32LE(0)).toString());
};

test('animals: every baked animal has its seven clip slots at 60 fps, moving ones with a speed', () => {
  for (const name of ANIMALS) {
    const h = header(name);
    assert.equal(h.fps, 60, name);
    assert.deepEqual(h.clips.map((c: any) => c.name.split(' ')[0]), Object.keys(ANIMAL_CLIPS), name);
    for (const c of h.clips) if (c.name === 'walk' || c.name === 'gallop' || c.name === 'trot') assert.ok(c.speed > (name.startsWith('chicken') ? 0.3 : 0.5), `${name} ${c.name} speed ${c.speed}`);
  }
});

test('animals: ANIMAL_BAKES, RIDER_BAKES, the coats, the farm animals, the fish and the catalog name the same animals', () => {
  assert.deepEqual([...[...ANIMAL_BAKES, ...RIDER_BAKES].map((a) => a.name), ...HORSE_COATS.slice(1).map(horseBody), ...FARM_BODIES, ...FISH_BODIES].sort(), [...ANIMALS].sort());
  assert.deepEqual(Object.keys(COATS), [...HORSE_COATS]);
});

for (const a of ANIMAL_BAKES) {
  test(`animals: ${a.name}'s planted hooves don't slide or sink, and its legs reach them (fresh bake)`, { skip: !fs.existsSync(a.file) && 'source GLB not here' }, () => {
    const b = bakeGlbAnimal(a);
    for (const c of b.baked.clips) {
      if (c.name !== 'walk' && c.name !== 'gallop' && c.name !== 'trot') continue;
      const r = slide(b.baked, b.hooves, c.name, c.speed);
      assert.ok(r.worstCm < 2, `${a.name} ${c.name}: drift ${r.worstCm.toFixed(2)} cm`);
      assert.ok(r.lowCm > -1, `${a.name} ${c.name}: a hoof ${(-r.lowCm).toFixed(2)} cm in the ground`);
      // The hoof rides its control bone exactly, so the drift can't see a leg that fell short of it.
      assert.ok((b.reach?.[c.name] ?? 0) < 0.5, `${a.name} ${c.name}: leg end ${b.reach?.[c.name]?.toFixed(2)} cm off its hoof`);
    }
  });
}

for (const a of ANIMAL_BAKES) {
  const skip = !fs.existsSync(a.file) && 'source GLB not here';
  // The pack's cattle stood with their fore hooves 1 cm up, so neither the lock nor the slide check
  // saw them planted, and "no drift" meant nothing.
  test(`animals: ${a.name} stands on all four hooves`, { skip }, () => {
    const { baked: b, hooves } = bakeGlbAnimal(a);
    const idle = b.clips[0]!;
    const low = { fl: Infinity, fr: Infinity, hl: Infinity, hr: Infinity };
    for (let f = 0; f < idle.count; f += 5) {
      const p = skinPositions(b.positions, b.bones, b.weights, matsAt(b, idle.start + f));
      for (const l of ['fl', 'fr', 'hl', 'hr'] as const) for (const i of hooves[l]) low[l] = Math.min(low[l], p[i * 3 + 1]! * 100);
    }
    for (const [l, y] of Object.entries(low)) assert.ok(Math.abs(y) < 0.5, `${a.name}'s ${l} hoof stands at ${y.toFixed(2)} cm`);
  });
  test(`animals: the foot lock adds no pop, whole-stance drift or hover to ${a.name}'s walk and gallop`, { skip }, () => {
    const locked = bakeGlbAnimal(a);
    const source = bakeGlbAnimal({ ...a, lockFeet: [] });
    const [on, off] = [locked.baked, source.baked];
    for (const c of ['walk', 'gallop']) {
      const [x, y] = [worstJump(on, c), worstJump(off, c)];
      assert.ok(x < y + 0.5, `${a.name} ${c}: worst one-frame jump ${x.toFixed(1)} cm locked, ${y.toFixed(1)} cm in the source`);
      const w = wholeStance(locked, source, c);
      assert.ok(w.driftCm < 2, `${a.name} ${c}: ${w.driftCm.toFixed(2)} cm drift over a whole stance`);
      assert.ok(w.hoverCm < 1.5, `${a.name} ${c}: a planted hoof hovers ${w.hoverCm.toFixed(2)} cm`);
    }
  });
}

// The trot and the rear are made in code (tools/bake/horseMoves.ts), so there's no source to hold them to.
test('animals: the horse trots on diagonal pairs and rears on planted hind hooves, without a snap', () => {
  const h = bakeGlbAnimal(ANIMAL_BAKES.find((x) => x.name === 'horse')!), b = h.baked;
  const at = (clip: string, f: number) => skinPositions(b.positions, b.bones, b.weights, matsAt(b, b.clips.find((c) => c.name === clip)!.start + f));
  const low = (p: ArrayLike<number>, l: 'fl' | 'fr' | 'hl' | 'hr'): number => Math.min(...h.hooves[l].map((i) => p[i * 3 + 1]!)) * 100;
  const trot = b.clips.find((c) => c.name === 'trot')!, rear = b.clips.find((c) => c.name === 'rear')!;
  let air = 0;
  for (let f = 0; f < trot.count; f++) {
    const p = at('trot', f), down = (['fl', 'hr', 'fr', 'hl'] as const).map((l) => low(p, l) < 0.8);
    assert.ok(!((down[0] || down[1]) && (down[2] || down[3])), `trot frame ${f}: both pairs down`);
    if (!down.some(Boolean)) air++;
  }
  assert.ok(air >= 4, `the trot is off the ground for ${air} frames of ${trot.count}`);
  assert.ok(worstJump(b, 'trot') < 6 && worstJump(b, 'rear') < 6, `worst one-frame jump: trot ${worstJump(b, 'trot').toFixed(1)}, rear ${worstJump(b, 'rear').toFixed(1)} cm`);
  const stand = at('idle', 0);
  let top = 0;
  for (let f = 0; f < rear.count; f++) {
    const p = at('rear', f);
    for (let i = 1; i < p.length; i += 3) assert.ok(p[i]! > -0.005, `rear frame ${f}: ${(p[i]! * 100).toFixed(1)} cm into the ground`);
    for (const l of ['hl', 'hr'] as const) for (const i of h.hooves[l]) for (let k = 0; k < 3; k++) assert.ok(Math.abs(p[i * 3 + k]! - stand[i * 3 + k]!) < 0.003, `rear frame ${f}: a hind hoof moves`);
    top = Math.max(top, Math.min(low(p, 'fl'), low(p, 'fr')));
  }
  assert.ok(top > 70, `both fore hooves come ${top.toFixed(0)} cm up`);
});

// 7g (owner: "the knight is sitting inside the horse"): a rider sits on its mount, not in it.
// Rider vertices inside the horse's body (under the back's top and within its width, binned by
// height and length) in idle, walk and gallop, every 5th frame; the tabard's crest cloth (tint
// slots 5 and 6) drapes over the rump and is let off.
test('animals: the rider sits on the horse, not inside it', () => {
  const c = readCrowd('public/units/horse-knight.bin');
  const nA = header('horse').vertices as number;
  const horseBones = header('horse').boneCount as number;
  const n = c.pos.length / 3;
  let worst = 0;
  // His widest point below the back (the feet): astride 46-49 cm from the middle, splayed over 70.
  let wide = 0;
  for (const clip of c.clips.filter((x) => x.name === 'idle' || x.name === 'walk' || x.name === 'gallop')) {
    for (let f = 0; f < clip.count; f += 5) {
      const p = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 2; k++) {
          const w = c.weights[i * 2 + k]! / 255;
          if (!w) continue;
          const o = ((clip.start + f) * c.boneCount + c.bones[i * 2 + k]!) * 12;
          const e = c.frames;
          const [x, y, z] = [c.pos[i * 3]!, c.pos[i * 3 + 1]!, c.pos[i * 3 + 2]!];
          for (let r = 0; r < 3; r++) p[i * 3 + r]! += w * (e[o + r * 4]! * x + e[o + r * 4 + 1]! * y + e[o + r * 4 + 2]! * z + e[o + r * 4 + 3]!);
        }
      }
      const half = new Map<string, number>();
      const top = new Map<number, number>();
      for (let i = 0; i < nA; i++) {
        const [x, y, z] = [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!];
        const k = `${Math.round(z / 0.04)},${Math.round(y / 0.05)}`;
        half.set(k, Math.max(half.get(k) ?? 0, Math.abs(x)));
        if (Math.abs(x) < 0.08) top.set(Math.round(z / 0.04), Math.max(top.get(Math.round(z / 0.04)) ?? -9, y));
      }
      for (let i = nA; i < n; i++) {
        const s = c.slots?.[i] ?? 0;
        if (s === 5 || s === 6) continue;
        const [x, y, z] = [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!];
        if (c.bones[i * 2]! >= horseBones + 10 && c.bones[i * 2]! <= horseBones + 17) wide = Math.max(wide, Math.abs(x)); // ball_l … thigh_r
        const hw = half.get(`${Math.round(z / 0.04)},${Math.round(y / 0.05)}`);
        const t = top.get(Math.round(z / 0.04));
        if (hw === undefined || t === undefined) continue;
        worst = Math.max(worst, Math.min(hw - Math.abs(x), t - y));
      }
    }
  }
  assert.ok(worst < 0.03, `rider up to ${(worst * 100).toFixed(1)} cm inside the horse`);
  assert.ok(wide < 0.55, `rider's legs splay ${(wide * 100).toFixed(0)} cm from the middle`);
});

// Coats cut the mesh along their markings: the horse must stay whole, standing and at a gallop
// (a neighbour cut elsewhere would open a slit, seen as area lost or gained).
test('animals: every horse coat keeps the horse whole and its movements shared', () => {
  const h = bakeGlbAnimal(ANIMAL_BAKES.find((x) => x.name === 'horse')!), run = h.baked.clips.find((c) => c.name === 'gallop')!;
  type B = typeof h.baked;
  const edges = (b: B, f: number): { area: number; open: number } => {
    const p = skinPositions(b.positions, b.bones, b.weights, matsAt(b, f)), at = (i: number): string => [0, 1, 2].map((d) => Math.round(p[i * 3 + d]! * 5000)).join();
    let area = 0;
    const seen = new Map<string, number>();
    for (let t = 0; t < b.index.length; t += 3) {
      const [i, j, k] = [b.index[t]!, b.index[t + 1]!, b.index[t + 2]!], u = [0, 1, 2].map((d) => p[j * 3 + d]! - p[i * 3 + d]!), v = [0, 1, 2].map((d) => p[k * 3 + d]! - p[i * 3 + d]!);
      area += Math.hypot(u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!) / 2;
      for (const [x, y] of [[i, j], [j, k], [k, i]] as const) { const e = [at(x), at(y)]; if (e[0] !== e[1]) seen.set(e.sort().join('|'), (seen.get(e.join('|')) ?? 0) + 1); }
    }
    return { area, open: [...seen.values()].filter((n) => n === 1).length };
  };
  const base = [h.baked.clips[0]!.start, run.start + 9].map((f) => edges(h.baked, f));
  for (const [name, coat] of Object.entries(COATS)) {
    const b = paint(h.baked, h.boneNames!, coat);
    if (name !== 'bay') {
      // The file in the game is this coat, on the horse's own movements.
      const file = readCrowd(`public/units/horse-${name}.bin`);
      assert.deepEqual(header(`horse-${name}`).frames, header('horse').frames, name);
      assert.deepEqual(header(`horse-${name}`).clips, header('horse').clips, name);
      assert.ok(file.col.length === b.colors.length && b.colors.every((x, i) => x === file.col[i]), `${name}: bake again (node tools/bake-animals.ts --only=horse)`);
    }
    assert.equal(b.frames, h.baked.frames, name);
    assert.ok(b.positions.length / 3 < 65536, name);
    [h.baked.clips[0]!.start, run.start + 9].forEach((f, k) => {
      const e = edges(b, f);
      assert.ok(Math.abs(e.area / base[k]!.area - 1) < 0.01, `${name}: area ${e.area.toFixed(4)} m², was ${base[k]!.area.toFixed(4)}`);
      assert.equal(e.open, base[k]!.open, `${name}: edges with no neighbour`);
    });
  }
});

test('animals: every coat turns up among many horses, the plain ones most', () => {
  const n = new Map<string, number>();
  for (let i = 0; i < 2000; i++) { const c = coatFor((i + 0.5) / 2000); n.set(c, (n.get(c) ?? 0) + 1); }
  assert.equal(n.size, HORSE_COATS.length);
  assert.ok(n.get('bay')! > n.get('spotted')! * 5);
  assert.equal(coatFor(0), 'bay');
});
