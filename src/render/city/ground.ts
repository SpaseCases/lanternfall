// The valley floor (M3b): a ground texture (4 texels a tile) with the season's grass, per-tile
// brightness so the grid still reads, and dirt paths worn from every home, work site and gate
// to the keep's door; plus grass tufts and rocks, kept off buildings and paths. Repainted when
// the town's grid or the season changes. Render-only: a stateless hash, never the sim's random.
// M3c: muted olive and straw grass, large dry and lush meadow patches shared with the hills
// (src/render/city/terrain.ts) so the valley's edge has no seam, more tufts with their own
// colours, and the rocks outside the valley sit on the hills.

import * as THREE from 'three';
import { BUILDINGS, GRID, TILE, type Season } from '../../sim/config.ts';
import { hash2 } from '../../sim/rng.ts';
import type { SimState } from '../../sim/types.ts';
import { buildGeometry, type Kit } from '../props.ts';
import { rock, tuft } from './nature.ts';
import { meadowDry, SEASON_DRY, SEASON_GRASS, terrainHeight, valueNoise } from './terrain.ts';

const TEX = 4;
const N = GRID * TEX;
const SPAN = GRID * TILE;
const DIRT: Record<Season, number> = { spring: 0x7a6146, summer: 0x86694a, autumn: 0x735a40, winter: 0x9a9088 };
const TUFTS = 2200;
const ROCKS = 70;

export interface Ground {
  texture: THREE.DataTexture;
  /** Repaints when the state, its grid or the season changed. */
  update(state: SimState, season: Season): void;
  setKit(kit: Kit): void;
}

export function createGround(scene: THREE.Scene): Ground {
  const data = new Uint8Array(N * N * 4);
  const texture = new THREE.DataTexture(data, N, N);
  texture.magFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  const wear = new Float32Array(N * N);
  // Per-texel noise never changes: worked out once.
  const bright = new Float32Array(N * N);
  const grit = new Float32Array(N * N);
  /** Meadow patches: 0 lush, 1 dry straw (large scale, the same field as the hills). */
  const dryness = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const wx = ((x + 0.5) / TEX) * TILE;
      const wz = ((y + 0.5) / TEX) * TILE;
      // Per tile (so the grid still reads), per texel, and a soft lush/dark swell over ~10 m.
      bright[i] = 0.9 + hash2((y >> 2) * GRID + (x >> 2), 9) * 0.08 + (hash2(i, 13) - 0.5) * 0.05 + (valueNoise(wx / 9, wz / 9, 19) - 0.5) * 0.12;
      grit[i] = 0.85 + hash2(i, 17) * 0.15;
      dryness[i] = meadowDry(wx, wz);
    }
  }

  // Grass normals point up, so tufts light like the ground they stand on (no dark sides).
  const tuftGeometry = (kit: Kit): THREE.BufferGeometry => {
    const g = buildGeometry(tuft(), kit, 0.12);
    const n = g.getAttribute('position').count;
    const up = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) up[i * 3 + 1] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(up, 3));
    return g;
  };
  const tuftMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const tufts = new THREE.InstancedMesh(tuftGeometry('smooth'), tuftMat, TUFTS);
  tufts.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(TUFTS * 3), 3);
  tufts.receiveShadow = true;
  tufts.frustumCulled = false;
  // No depth writes: the pixel looks outline depth breaks, and a thousand tiny tufts
  // outlined read as dark speckle from above. Drawn after the ground so it can't cover them.
  tuftMat.depthWrite = false;
  tufts.renderOrder = 1;
  const rockMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const rocks = new THREE.InstancedMesh(buildGeometry(rock(5), 'smooth'), rockMat, ROCKS);
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  rocks.frustumCulled = false;
  scene.add(tufts, rocks);

  /** Soft disc of wear at texel (u, v). */
  const stamp = (u: number, v: number, r: number, k: number): void => {
    const r2 = r * r;
    for (let y = Math.floor(v - r); y <= Math.ceil(v + r); y++) {
      for (let x = Math.floor(u - r); x <= Math.ceil(u + r); x++) {
        if (x < 0 || y < 0 || x >= N || y >= N) continue;
        const d2 = (x + 0.5 - u) ** 2 + (y + 0.5 - v) ** 2;
        if (d2 > r2) continue;
        wear[y * N + x] = Math.min(1.6, wear[y * N + x]! + k * (1 - d2 / r2));
      }
    }
  };
  /** A wobbling worn line between two world points. */
  const path = (x0: number, z0: number, x1: number, z1: number, seed: number, width: number): void => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.ceil((len / TILE) * TEX * 2);
    const nx = -(z1 - z0) / (len || 1);
    const nz = (x1 - x0) / (len || 1);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      // A gentle meander, zero at both ends.
      const off = Math.sin(t * Math.PI) * (hash2(seed, 1) - 0.5) * 3 + Math.sin(t * 9 + seed) * 0.25;
      const x = x0 + (x1 - x0) * t + nx * off;
      const z = z0 + (z1 - z0) * t + nz * off;
      stamp((x / TILE) * TEX, (z / TILE) * TEX, width, 0.35);
    }
  };

  let lastKey = '';
  let lastState: SimState | null = null;
  let lastRev = -1;
  let lastSeason: Season | null = null;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const tuftC = new THREE.Color();
  const dryC = new THREE.Color();

  const paint = (state: SimState, season: Season): void => {
    // Footprints, for keeping tufts and rocks off buildings.
    const solid = new Uint8Array(GRID * GRID);
    for (const b of state.buildings) {
      const s = BUILDINGS[b.kind].size;
      for (let y = b.y; y < b.y + s; y++) for (let x = b.x; x < b.x + s; x++) if (x >= 0 && y >= 0 && x < GRID && y < GRID) solid[y * GRID + x] = 1;
    }
    // Paths: from each home, work site and gate to the keep's door (its +z face), plus a
    // trodden square in front of it.
    wear.fill(0);
    const keep = state.buildings.find((b) => b.kind === 'keep');
    if (keep) {
      const ks = BUILDINGS.keep.size * TILE;
      const kx = keep.x * TILE + ks / 2;
      const kz = keep.y * TILE + ks + 1.2;
      stamp((kx / TILE) * TEX, (kz / TILE) * TEX, TEX * 1.3, 1.2);
      for (const b of state.buildings) {
        if (b.kind === 'keep' || b.kind === 'wall' || b.kind === 'tower') continue;
        const s = BUILDINGS[b.kind].size * TILE;
        const bx = b.x * TILE + s / 2;
        const bz = b.y * TILE + s / 2;
        path(bx, bz, kx, kz, b.id, b.kind === 'gate' ? 1.9 : 1.4);
        if (b.kind === 'gate') {
          // The road carries on out of the gate, straight across its wall (the run's normal).
          const ew = state.buildings.some((o) => (o.kind === 'wall' || o.kind === 'tower') && o.y === b.y && Math.abs(o.x - b.x) === 1);
          const out = ew ? Math.sign(bz - kz) || 1 : Math.sign(bx - kx) || 1;
          path(bx, bz, ew ? bx : bx + out * 14, ew ? bz + out * 14 : bz, b.id + 1, 1.9);
        }
      }
    }
    // Mixed straight in sRGB bytes (no colour conversions per texel: this runs on a build).
    const g = SEASON_GRASS[season];
    const dy = SEASON_DRY[season];
    const d = DIRT[season];
    const g0r = (g >> 16) & 255, g0g = (g >> 8) & 255, g0b = g & 255;
    const yr = (dy >> 16) & 255, yg = (dy >> 8) & 255, yb = dy & 255;
    const dr = (d >> 16) & 255, dg = (d >> 8) & 255, db = d & 255;
    for (let y = 0; y < N; y++) {
      // The ground plane's v runs from world z = SPAN down to 0, so rows go in flipped.
      let o = (N - 1 - y) * N * 4;
      for (let x = 0; x < N; x++, o += 4) {
        const i = y * N + x;
        const w = wear[i]!;
        const k = bright[i]!;
        const t0 = dryness[i]!;
        const gr = g0r + (yr - g0r) * t0;
        const gg = g0g + (yg - g0g) * t0;
        const gb = g0b + (yb - g0b) * t0;
        if (w <= 0) {
          data[o] = gr * k;
          data[o + 1] = gg * k;
          data[o + 2] = gb * k;
        } else {
          const t = Math.min(1, w * 1.4) * grit[i]!;
          data[o] = gr * k + (dr - gr * k) * t;
          data[o + 1] = gg * k + (dg - gg * k) * t;
          data[o + 2] = gb * k + (db - gb * k) * t;
        }
        data[o + 3] = 255;
      }
    }
    texture.needsUpdate = true;

    // Tufts: on grass only, clumped a little (pairs of hashes per candidate).
    let n = 0;
    for (let i = 0; n < TUFTS && i < TUFTS * 3; i++) {
      const x = hash2(i, 31) * SPAN;
      const z = hash2(i, 32) * SPAN;
      const tx = Math.floor(x / TILE);
      const tz = Math.floor(z / TILE);
      if (solid[tz * GRID + tx]) continue;
      if (wear[Math.floor((z / TILE) * TEX) * N + Math.floor((x / TILE) * TEX)]! > 0.15) continue;
      const s = 0.7 + hash2(i, 33) * 0.8;
      q.setFromAxisAngle(up, hash2(i, 34) * Math.PI * 2);
      // Each tuft takes its patch's colour (lush or straw), a little lighter or darker.
      const t0 = meadowDry(x, z);
      const k = (season === 'winter' ? 0.8 : 0.88) * (0.85 + hash2(i, 36) * 0.3);
      tuftC.setHex(SEASON_GRASS[season]).lerp(dryC.setHex(SEASON_DRY[season]), t0).multiplyScalar(k);
      tufts.setColorAt(n, tuftC);
      tufts.setMatrixAt(n++, m.compose(pos.set(x, 0, z), q, scl.set(s, s * (0.8 + hash2(i, 35) * 0.5), s)));
    }
    tufts.count = n;
    tufts.instanceMatrix.needsUpdate = true;
    tufts.instanceColor!.needsUpdate = true;

    n = 0;
    for (let i = 0; n < ROCKS && i < ROCKS * 4; i++) {
      // Half in the valley, half just outside it among the trees.
      const inside = i % 2 === 0;
      let x = hash2(i, 41) * SPAN;
      let z = hash2(i, 42) * SPAN;
      if (!inside) {
        const side = Math.floor(hash2(i, 43) * 4);
        const d = -2 - hash2(i, 44) * 14;
        if (side === 0) z = d;
        else if (side === 1) z = SPAN - d;
        else if (side === 2) x = d;
        else x = SPAN - d;
      } else {
        const tx = Math.floor(x / TILE);
        const tz = Math.floor(z / TILE);
        if (solid[tz * GRID + tx]) continue;
        if (wear[Math.floor((z / TILE) * TEX) * N + Math.floor((x / TILE) * TEX)]! > 0.05) continue;
      }
      const s = (inside ? 0.35 : 0.6) + hash2(i, 45) * (inside ? 0.45 : 1.1);
      q.setFromAxisAngle(up, hash2(i, 46) * Math.PI * 2);
      // Outside the valley a rock sits on the hills.
      rocks.setMatrixAt(n++, m.compose(pos.set(x, inside ? 0 : terrainHeight(x, z), z), q, scl.set(s, s, s)));
    }
    rocks.count = n;
    rocks.instanceMatrix.needsUpdate = true;
  };

  return {
    texture,
    update(state, season) {
      // Repaint only when a path's end (home, work site, gate, keep) or the season changed.
      // Walls and towers come and go in a siege (every breach bumps gridRev); a tuft under a
      // new wall is hidden inside it, and a broken wall's tile just stays bare.
      if (state === lastState && state.gridRev === lastRev && season === lastSeason) return;
      lastState = state;
      lastRev = state.gridRev;
      lastSeason = season;
      let key = season;
      for (const b of state.buildings) if (b.kind !== 'wall' && b.kind !== 'tower') key += `|${b.id}:${b.kind}:${b.x},${b.y}`;
      if (key === lastKey) return;
      lastKey = key;
      paint(state, season);
    },
    setKit(kit) {
      tufts.geometry.dispose();
      rocks.geometry.dispose();
      tufts.geometry = tuftGeometry(kit);
      rocks.geometry = buildGeometry(rock(5), kit, 0.18);
    },
  };
}
