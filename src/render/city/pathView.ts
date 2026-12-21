// The worn paths drawn (src/render/paths.ts remembers where villagers walk). A small map of the wear,
// one texel a metre, is read by the valley floor's shader (turf.ts): thin dry grass first, then a
// narrow dirt track with ragged edges, trodden slush in winter. The map is refreshed with the ground's
// own look-over (once a game hour), never repainting the big ground texture. `trodden` marks the tiles
// too busy for what the renderer strews about (bushes, ferns, logs, yard props); trees the sim uses stay.

import * as THREE from 'three';
import { GRID, TILE, type Season } from '../../sim/config.ts';
import type { SimState } from '../../sim/types.ts';
import { PATH_N, pathShape, pathsOf, type Paths } from '../paths.ts';
import type { TurfPaths } from './turf.ts';

/** Dry, flattened grass beside a path, and the earth of the path itself (sRGB). */
const THIN: Record<Season, number> = { spring: 0x86804c, summer: 0x9a8a50, autumn: 0x91774a, winter: 0xb4b2a8 };
const EARTH: Record<Season, number> = { spring: 0x685848, summer: 0x78664f, autumn: 0x625241, winter: 0x847b6e };
/** A tile counts as trodden from the first level and stays so down to the second. */
const TROD = 0.4;
const REGROWN = 0.18;
/** Steps the plants are thinned in: a cell's plants are placed again when its wear crosses one. */
const STEPS = 10;

export interface PathView {
  uniforms: TurfPaths;
  /** Per tile: 1 where people walk too much for bushes and yard things. */
  trodden: Uint8Array;
  troddenRev: number;
  /** Reads the town's paths; returns the cells whose plants must be placed again (null: none). */
  update(state: SimState, season: Season): Set<number> | null;
  /** Wear as drawn, 0..1, at x, z (m). */
  at(x: number, z: number): number;
}

export function createPathView(): PathView {
  const data = new Uint8Array(PATH_N * PATH_N);
  const texture = new THREE.DataTexture(data, PATH_N, PATH_N, THREE.RedFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  const uniforms: TurfPaths = {
    uPaths: { value: texture },
    uPathSpan: { value: GRID * TILE },
    uPathThin: { value: new THREE.Color() },
    uPathEarth: { value: new THREE.Color() },
  };
  let last: Paths | null = null;
  let lastRev = -1;
  let drawn = new Map<number, number>();
  const view: PathView = {
    uniforms,
    trodden: new Uint8Array(GRID * GRID),
    troddenRev: 0,
    update(state, season) {
      uniforms.uPathThin.value.setHex(THIN[season]);
      uniforms.uPathEarth.value.setHex(EARTH[season]);
      const p = pathsOf(state);
      if (p === last && p.rev === lastRev) return null;
      last = p;
      lastRev = p.rev;
      const next = pathShape(p);
      const moved = new Set<number>();
      const most = new Map<number, number>();
      const put = (k: number, v: number): void => {
        if (Math.floor((v * STEPS) / 256) !== Math.floor((data[k]! * STEPS) / 256)) moved.add(k);
        data[k] = v;
        const t = Math.floor(Math.floor(k / PATH_N) / TILE) * GRID + Math.floor((k % PATH_N) / TILE);
        most.set(t, Math.max(most.get(t) ?? 0, v / 255));
      };
      for (const k of drawn.keys()) if (!next.has(k)) put(k, 0);
      for (const [k, w] of next) put(k, Math.round(w * 255));
      drawn = next;
      texture.needsUpdate = true;
      let changed = false;
      for (const [t, w] of most) {
        const on = w >= (view.trodden[t] ? REGROWN : TROD) ? 1 : 0;
        if (on === view.trodden[t]) continue;
        view.trodden[t] = on;
        changed = true;
      }
      if (changed) view.troddenRev++;
      return moved.size ? moved : null;
    },
    at(x, z) {
      const fx = Math.max(0, Math.min(PATH_N - 1.001, x - 0.5));
      const fz = Math.max(0, Math.min(PATH_N - 1.001, z - 0.5));
      const i = Math.floor(fx);
      const j = Math.floor(fz);
      const u = fx - i;
      const v = fz - j;
      const k = j * PATH_N + i;
      return ((data[k]! * (1 - u) + data[k + 1]! * u) * (1 - v) + (data[k + PATH_N]! * (1 - u) + data[k + PATH_N + 1]! * u) * v) / 255;
    },
  };
  return view;
}
