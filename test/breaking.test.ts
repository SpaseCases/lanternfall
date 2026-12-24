// 11c: stone walls break down in three steps (render-only, no browser): each step takes more of the
// wall and leaves more at its foot, no two spans break alike, nothing goes right through, and the
// floor people stand on stays whole.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { greatTowers, type Model } from '../src/render/city/buildings.ts';
import { BREAK, LATE } from '../src/render/city/breaking.ts';
import { wallModels, type StoneLook } from '../src/render/city/wallLooks.ts';
import { partsAtWear, WORN_MOST } from '../src/render/city/wearing.ts';
import { dyed } from '../src/render/heraldry.ts';
import { visibleGeometry } from '../src/render/hidden.ts';
import type { Part } from '../src/render/props.ts';
import { ROOF } from '../src/sim/stairTower.ts';

const LOOKS = ['A', 'B', 'C'] as const;
const WEARS = [0, 0.4, 0.65, 0.9] as const;
const SPANS = ['wallSpanA', 'wallSpanB', 'wallSpanC', 'wallSpanPlain'] as const;
const WALK = 2.2;
const DECK = 5.6;
const STEP = 0.05;

/** Is a point inside a box or a plain upright part? (Turned boxes by their own frame; tilted ones not at all.) */
const holds = (p: Part, x: number, y: number, z: number): boolean => {
  if (p.s !== 'box' || p.rx || p.rz || y < p.y || y > p.y + p.h) return false;
  const [c, s] = [Math.cos(p.ry ?? 0), Math.sin(p.ry ?? 0)];
  const [dx, dz] = [x - p.x, z - p.z];
  return Math.abs(dx * c - dz * s) <= p.w / 2 + 1e-6 && Math.abs(dx * s + dz * c) <= p.d / 2 + 1e-6;
};
const solidAt = (parts: Part[], x: number, y: number, z: number): boolean => parts.some((p) => holds(p, x, y, z));

/** How much stands in a box of space, in small cubes. */
function standing(parts: Part[], [x0, x1, y0, y1, z0, z1]: readonly number[]): number {
  let n = 0;
  const boxes = parts.filter((p) => p.s === 'box');
  for (let x = x0! + STEP; x < x1!; x += STEP * 2) for (let y = y0! + STEP; y < y1!; y += STEP * 2) for (let z = z0! + STEP; z < z1!; z += STEP * 2) if (solidAt(boxes, x, y, z)) n++;
  return n;
}
const ROOMS: Record<string, readonly number[]> = {
  ...Object.fromEntries(SPANS.map((k) => [k, [-0.5, 0.5, 0.6, 4, -0.95, 0.65]])),
  wallPier: [-1, 1, 0.7, 2.1, -1, 1],
  towerWall: [-1.5, 1.5, 1.2, 7.5, -1.5, 1.5],
};

test('steps 2 and 3 are past what the years alone do, and all of it shows by the end', () => {
  assert.ok(BREAK[0] < WORN_MOST && BREAK[1] > WORN_MOST && BREAK[2] > BREAK[1] + LATE && BREAK[2] + LATE < 0.9);
});

test('each step takes more of the wall and leaves more at its foot', () => {
  for (const look of LOOKS) {
    const all = wallModels(look, 'A');
    for (const [k, room] of Object.entries(ROOMS)) {
      const at = WEARS.map((w) => partsAtWear(all[k]!, w));
      const left = at.map((p) => standing(p, room));
      assert.ok(left[1]! <= left[0]! && left[2]! < left[1]! * 0.985 && left[3]! < left[2]! * 0.97, `${look} ${k}: ${left.join(' ')}`);
      const foot = at.map((p) => p.filter((q) => q.worn === undefined && q.y < 1 && Math.hypot(q.x, q.z) > 0 && (q.rx || q.s === 'cone')).length);
      assert.ok(foot[0] === foot[1] && foot[2]! > foot[1]! && foot[3]! > foot[2]!, `${look} ${k} rubble: ${foot.join(' ')}`);
    }
  }
});

test('cracks show from the first step', () => {
  for (const look of LOOKS) for (const k of [...SPANS, 'wallPier', 'towerWall', 'stairSideA', 'stairSideB']) {
    const cracks = (w: number): number => partsAtWear(wallModels(look, 'A')[k]!, w).filter((p) => p.s === 'mesh' && !p.skin).length;
    assert.equal(cracks(0), 0, `${look} ${k}`);
    assert.ok(cracks(0.45) >= 3, `${look} ${k}`);
  }
});

test('no hole goes right through, and the floors stay', () => {
  for (const look of LOOKS) {
    const all = wallModels(look, 'A');
    const floor = (m: Model, xs: number[], y: number, zs: number[], name: string): void => {
      for (const w of WEARS) {
        const p = partsAtWear(m, w);
        for (const x of xs) for (const z of zs) assert.ok(solidAt(p, x, y, z), `${look} ${name}: no floor at ${x}, ${z} at wear ${w}`);
      }
    };
    // A man's middle keeps within 0.15 m of the walk's (wallWalk.ts), his feet as wide again.
    for (const k of SPANS) floor(all[k]!, [-0.45, -0.2, 0, 0.2, 0.45], WALK - 0.02, [-0.3, -0.1, 0.1, 0.3, 0.45], k);
    floor(all.wallPier!, [-0.7, 0, 0.7], WALK - 0.02, [-0.7, 0, 0.7], 'wallPier');
    floor(all.towerWall!, [-1, 0, 1], DECK, [-1, 0, 1], 'towerWall');
    floor(all.stairCore!, [-1, 0, 1], ROOF - 0.1, [1, 1.4], 'stairCore');
    floor(all.engineCore!, [-1, 0, 1], ROOF - 0.1, [-1, 0, 1], 'engineCore');
    for (const k of SPANS) for (let x = -0.45; x < 0.5; x += 0.1) for (let y = 0.1; y < WALK - 0.1; y += 0.1) assert.ok(solidAt(partsAtWear(all[k]!, 0.95), x, y, 0), `${look} ${k}: a hole at ${x}, ${y}`);
    // The stair tower's panels: the lining behind the bites.
    for (const k of ['stairSideA', 'stairSideB']) for (let x = 0.1; x < 1.5; x += 0.1) for (let y = 0.1; y < ROOF - 0.3; y += 0.1) assert.ok(solidAt(partsAtWear(all[k]!, 0.95), k.endsWith('A') ? -x : x, y, 1.62), `${look} ${k}: a hole at ${x}, ${y}`);
  }
});

test('neighbouring spans break differently', () => {
  for (const look of LOOKS as readonly StoneLook[]) {
    const all = wallModels(look, 'A');
    for (const w of [0.65, 0.9]) {
      const shape = SPANS.map((k) => { const p = partsAtWear(all[k]!, w); let s = ''; for (let x = -0.45; x < 0.5; x += 0.1) for (let y = 0.7; y < 3.6; y += 0.1) s += solidAt(p, x, y, -0.55) ? 1 : 0; return s; });
      for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) {
        const off = [...shape[i]!].filter((c, n) => c !== shape[j]![n]).length / shape[i]!.length;
        assert.ok(off > 0.08, `${look} at ${w}: ${SPANS[i]} and ${SPANS[j]} differ by ${off.toFixed(2)}`);
      }
    }
  }
});

test('what is covered at every wear is left out, and only that', () => {
  const inner = { s: 'box', x: 0, y: 1, z: 0, w: 0.2, h: 0.2, d: 0.2, c: 0xffffff } as const;
  const big = { s: 'box', x: 0, y: 0.5, z: 0, w: 1, h: 1, d: 1, c: 0xffffff } as const;
  const count = (p: Part[]): number => visibleGeometry(p).getAttribute('position').count / 3;
  assert.equal(count([inner, { ...big, gone: 0.5 }, { ...big, worn: 0.5 }]), 24, 'one cover after another');
  assert.equal(count([inner, { ...big, gone: 0.5 }, { ...big, worn: 0.6 }]), 36, 'bare in between');
  assert.equal(count([{ ...inner, gone: 0.4 }, { ...big, gone: 0.5 }]), 12, 'gone before its cover');
});

test('11: archer towers wear roofs laid in pieces: painted ones take the crest’s dye, built-up ones are slate all over', () => {
  const near = (c: number, base: number): boolean => { const k = (c & 255) / (base & 255); return [16, 8].every((s) => Math.abs(((c >> s) & 255) - ((base >> s) & 255) * k) < 6); };
  for (const [stone, log] of [['A', 'C'], ['B', 'A'], ['C', 'B']] as const) {
    const m = wallModels(stone, log);
    const great = greatTowers(m as Parameters<typeof greatTowers>[0]);
    for (const k of ['towerTimber', 'towerLookout', ...(stone === 'B' ? ['towerWall' as const] : [])] as const) {
      const pieces = m[k]!.parts.filter((p) => p.skin);
      assert.ok(pieces.length >= 4, `${k} ${stone}${log}: no laid roof`);
      if (log === 'B') for (const c of pieces.flatMap((p) => p.vc!)) assert.notEqual(dyed(c), c, `${k}: ${c.toString(16)} takes no dye`);
      const g = great[`${k}Great`];
      const tile = pieces[0]!.c;
      for (const p of [...g.parts, ...(g.worn ?? [])]) if (p.skin || (p.rx && p.s === 'box' && p.y > 5.5)) assert.ok(!near(p.c, tile), `${k}Great: a piece is still ${p.c.toString(16)}`);
    }
  }
});
