// Shared by the ground's tests (13): a town, a ground that lives through its changes, and a check against a fresh painting.

import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GRID, type Season } from '../src/sim/config.ts';
import { seasonOf } from '../src/sim/clock.ts';
import { useValley } from '../src/sim/land.ts';
import type { SimState } from '../src/sim/types.ts';
import { valleyFor } from '../src/sim/valley.ts';
import { createGround, type Ground } from '../src/render/city/ground.ts';
import type { PathView } from '../src/render/city/pathView.ts';
import { forestTown } from '../tools/forester-preview.ts';

export interface GroundCase {
  s: SimState;
  season: Season;
  keep: { x: number; y: number };
  kept: Ground;
  /** The kept ground, brought up to date, against one painted from scratch: texels, bare tiles, grass and flowers. */
  same(season: Season, what: string): void;
  /** The same, against the ground as it first was (cheaper: nothing is painted). */
  asAtFirst(what: string): void;
}

export function groundCase(): GroundCase {
  const { s } = forestTown(1);
  useValley(valleyFor(s.seed));
  const paths = { trodden: new Uint8Array(GRID * GRID), troddenRev: 0, update: () => null, at: () => 0 } as unknown as PathView;
  const keep = s.buildings.find((b) => b.kind === 'keep')!;
  const make = (): { scene: THREE.Scene; g: Ground } => {
    const scene = new THREE.Scene();
    const g = createGround(scene, paths);
    g.setView(keep.x * 2, keep.y * 2, keep.x * 2, keep.y * 2, 2);
    return { scene, g };
  };
  /** Everything drawn: the ground's texels, and each grass and flower mesh's places and colours. */
  const picture = ({ scene, g }: ReturnType<typeof make>): Buffer[] => {
    const out = [Buffer.from((g.texture.image.data as Uint8Array).slice()), Buffer.from(g.bare.slice())];
    for (const o of scene.children as THREE.InstancedMesh[]) {
      for (const [a, k] of [[o.instanceMatrix, 16], [o.instanceColor, 3]] as const) if (a) out.push(Buffer.from((a.array as Float32Array).slice(0, o.count * k).buffer));
    }
    return out;
  };
  const kept = make();
  const same = (season: Season, what: string): void => {
    const fresh = make();
    fresh.g.update(s, season);
    check(season, picture(fresh), what);
  };
  const check = (season: Season, b: Buffer[], what: string): void => {
    for (let k = 0; k < 9; k++) kept.g.update(s, season); // (13b: a new season grows its grass over seven frames)
    const a = picture(kept);
    assert.equal(a.length, b.length);
    a.forEach((x, k) => assert.ok(x.equals(b[k]!), `${what}: part ${k} differs from a fresh painting`));
  };
  const season = seasonOf(s.tick);
  kept.g.update(s, season);
  const first = picture(kept);
  return { s, season, keep, kept: kept.g, same, asAtFirst: (what) => check(season, first, what) };
}
