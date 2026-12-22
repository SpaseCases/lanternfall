// Nature look (Dec 2026; owner: "not clipping is a primary priority"): no leaves cut off from
// their tree, no marks standing out of the bark, and the parts well-formed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Clump } from '../src/render/city/foliage.ts';
import * as N from '../src/render/city/nature.ts';
import { buildGeometry, type Part } from '../src/render/props.ts';

type P3 = readonly [number, number, number];
/** Inside a clump's own body (its corners reach in to 0.8 of its size at the least). */
const inside = (p: P3, c: Clump, k = 1): boolean => ((p[0] - c.x) / (c.w / 2)) ** 2 + ((p[1] - c.y) / (c.h / 2)) ** 2 + ((p[2] - c.z) / (c.w / 2)) ** 2 <= k * k;

test('nature: every clump of leaves sits on a limb or grows out of one that does, and every limb ends in leaves', () => {
  for (const [name, { clumps, limbs: out }] of Object.entries(N.TREE_PLANS.crowns)) {
    // The birch's trunk runs on up into its top clump.
    const limbs: P3[][] = name === 'birch' ? [...out, N.TREE_PLANS.birch.map(([x, y, z]) => [x, y, z] as const)] : [...out];
    const held = clumps.map((c) => limbs.some((l) => inside(l[l.length - 1]!, c, 0.75)));
    for (let pass = 0; pass < clumps.length; pass++) {
      clumps.forEach((c, i) => {
        if (held[i]) return;
        // Joined: some point is well inside both.
        held[i] = clumps.some((d, j) => held[j] && [0.3, 0.4, 0.5, 0.6, 0.7].some((t) => { const p: P3 = [c.x + (d.x - c.x) * t, c.y + (d.y - c.y) * t, c.z + (d.z - c.z) * t]; return inside(p, c, 0.75) && inside(p, d, 0.75); }));
      });
    }
    held.forEach((h, i) => assert.ok(h, `${name}: clump ${i} floats`));
    limbs.forEach((l, i) => assert.ok(clumps.some((c) => inside(l[l.length - 1]!, c)), `${name}: limb ${i} ends outside the leaves`));
  }
});

test('nature: each conifer tier starts inside the one below it, so no gap shows the trunk', () => {
  for (const [name, tiers] of Object.entries(N.TREE_PLANS.tiers)) {
    for (let i = 1; i < tiers.length; i++) {
      const lo = tiers[i - 1]![0];
      const hi = tiers[i]![0];
      assert.ok(hi.y < lo.y + lo.h * 0.75, `${name}: tier ${i} starts over the top of tier ${i - 1}`);
    }
  }
});

test('nature: the birch marks lie in the bark, no hoop or plate standing off it', () => {
  const marks = N.birchTrunk().at(-1)!;
  const ring = N.TREE_PLANS.birch;
  for (let i = 0; i < marks.v!.length; i += 3) {
    const [x, y, z] = [marks.v![i]!, marks.v![i + 1]!, marks.v![i + 2]!];
    let k = 0;
    while (k + 2 < ring.length && ring[k + 1]![1] < y) k++;
    const [a, b] = [ring[k]!, ring[k + 1]!];
    const t = (y - a[1]) / (b[1] - a[1]);
    const at = (j: 0 | 2 | 3): number => a[j] + (b[j] - a[j]) * t;
    const off = Math.hypot(x - at(0), z - at(2)) - at(3);
    assert.ok(off < 0.012, `a mark stands ${(off * 100).toFixed(1)} cm off the bark at ${y.toFixed(2)} m`);
  }
});

test('nature: trees keep to a triangle budget, and every model builds in the smooth and the voxel look', () => {
  const tris = (p: Part[]): number => {
    const g = buildGeometry(p, 'smooth');
    for (const v of g.getAttribute('position').array) assert.ok(Number.isFinite(v));
    return (g.index?.count ?? g.getAttribute('position').count) / 3;
  };
  const budget: [string, Part[], number][] = [
    ['pine', [...N.pineCrown(), ...N.pineTrunk()], 420],
    ['spruce', [...N.spruceCrown(), ...N.spruceTrunk()], 460],
    ['oak', [...N.oakCrown(), ...N.oakTrunk()], 800],
    ['birch', [...N.birchCrown(), ...N.birchTrunk()], 480],
    ['far pine', N.farPine(), 80],
    ['far oak', N.farOak(), 70],
    ['far birch', N.farBirch(), 70],
    ['bare far oak', N.farBareOak(), 70],
    ['bare far birch', N.farBareBirch(), 70],
    ['tuft', N.tuft(), 30],
    ['short grass', N.turfTuft(), 12],
    ['flower', N.flower(), 48],
    ['reeds', N.reeds(), 80],
    ['sedge', N.sedge(), 40],
    ['river stone', N.riverStone(), 24],
    ['pebbles', N.pebbles(), 96],
  ];
  for (const [name, p, most] of budget) {
    const n = tris(p);
    assert.ok(n > 0 && n <= most, `${name}: ${n} triangles (budget ${most})`);
    assert.ok(buildGeometry(p, 'voxel', name === 'tuft' || name === 'short grass' || name === 'flower' || name === 'reeds' || name === 'sedge' || name === 'pebbles' ? 0.12 : 0.3).getAttribute('position').count > 0, `${name}: voxel`);
  }
});
