// The valley floor (M3b): a ground texture (4 texels a tile) with the season's grass, per-tile
// brightness so the grid still reads, and dirt paths worn from every home, work site and gate
// to the keep's door; plus grass tufts and rocks, kept off buildings and paths. Repainted when
// the town's grid or the season changes. Render-only: a stateless hash, never the sim's random.
// M3c: muted olive and straw grass, large dry and lush meadow patches shared with the hills
// (src/render/city/terrain.ts) so the valley's edge has no seam, more tufts with their own
// colours, and the rocks outside the valley sit on the hills.
// Round 2: no build-plate look (no per-tile checker), the woods' leaf litter and the rocky
// patches show on the floor, roads are painted as packed gravel, tufts stand on the land, and
// the valley's boulders moved to forest.ts (cleared with the trees). `bare` marks each tile a
// road or a worn path covers, for clearing the woods.

import * as THREE from 'three';
import { BUILDINGS, GRID, TILE, type Season } from '../../sim/config.ts';
import { hash2 } from '../../sim/rng.ts';
import type { SimState } from '../../sim/types.ts';
import { buildGeometry, type Kit } from '../props.ts';
import { flower, rock, tuft } from './nature.ts';
import { sway } from './wind.ts';
import { QUALITY, type QualityDef } from '../quality.ts';
import { roadMask } from '../../sim/roads.ts';
import { CORE, FORD, STEEP, WATER } from '../../sim/landgen.ts';
import { NO_REGION, valleyFor } from '../../sim/valley.ts';
import { edgeDistance, forestDensity, meadowDry, rockiness, SEASON_DRY, SEASON_GRASS, terrainHeight, valueNoise } from './terrain.ts';

const TEX = 4;
const N = GRID * TEX;
const SPAN = GRID * TILE;
const DIRT: Record<Season, number> = { spring: 0x7a6146, summer: 0x86694a, autumn: 0x735a40, winter: 0x9a9088 };
/** Packed gravel roads (round 2), paler and greyer than the worn dirt paths. */
const ROAD_C: Record<Season, number> = { spring: 0x8d7c62, summer: 0x978466, autumn: 0x86745c, winter: 0xa8a29a };
/** Leaf litter under the valley's groves, and grey stony ground in its rocky patches. */
const LITTER: Record<Season, number> = { spring: 0x55603a, summer: 0x535c37, autumn: 0x80582c, winter: 0xb3b8b6 };
const STONY: Record<Season, number> = { spring: 0x857f70, summer: 0x8a8371, autumn: 0x81786a, winter: 0xbfc2c2 };
// Round 3: more grass (five-blade tufts) and wildflowers among it.
// M6: the valley is 4× the area (256 m); grass and flowers ×2, rocks ×3.
const TUFTS = 10000;
const FLOWERS = 2800;
/** Wildflower colours by season ([colour, weight]); autumn has a few late ones, winter none. */
const FLOWER_C: Record<Season, readonly (readonly [number, number])[]> = {
  spring: [[0xf2e8d8, 3], [0xe8c94a, 3], [0xb7a6e0, 2], [0xe7a3b8, 2]],
  summer: [[0xf0ead8, 2], [0xd8b23a, 2], [0xc8433a, 2], [0x8f86d0, 2], [0xe39cc0, 1]],
  autumn: [[0xc9a640, 2], [0x9a7fb8, 1]],
  winter: [],
};
const FLOWER_SHARE: Record<Season, number> = { spring: 0.5, summer: 0.55, autumn: 0.12, winter: 0 };
const ROCKS = 210;
/** 6c: the land's flat colours until 6d (water, ford gravel, mountain rock, steep stony ground), sRGB bytes. */
const LAND_C = { water: [54, 86, 120], ford: [146, 132, 104], core: [104, 100, 96], steep: [128, 122, 110] } as const;

export interface Ground {
  texture: THREE.DataTexture;
  /** Per tile: 1 under a road or a worn path (the woods clear there). */
  bare: Uint8Array;
  /** Bumped on every repaint of `bare`. */
  bareRev: number;
  /** Repaints when the state, its grid or the season changed. */
  update(state: SimState, season: Season): void;
  setKit(kit: Kit): void;
  /** Round 4: thins grass and flowers by the quality setting. */
  setQuality(q: QualityDef): void;
}

export function createGround(scene: THREE.Scene): Ground {
  const data = new Uint8Array(N * N * 4);
  const texture = new THREE.DataTexture(data, N, N);
  texture.magFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  const wear = new Float32Array(N * N);
  const paved = new Float32Array(N * N);
  const bare = new Uint8Array(GRID * GRID);
  // Per-texel noise never changes: worked out once.
  const bright = new Float32Array(N * N);
  const grit = new Float32Array(N * N);
  /** Meadow patches: 0 lush, 1 dry straw (large scale, the same field as the hills). */
  const dryness = new Float32Array(N * N);
  /** Leaf litter under groves, and stony ground in rocky patches, 0..1. */
  const litter = new Float32Array(N * N);
  const stony = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const wx = ((x + 0.5) / TEX) * TILE;
      const wz = ((y + 0.5) / TEX) * TILE;
      // Per texel and a soft lush/dark swell over ~10 m (no per-tile checker: no build-plate look).
      bright[i] = 0.94 + (hash2(i, 13) - 0.5) * 0.06 + (valueNoise(wx / 9, wz / 9, 19) - 0.5) * 0.13 + (valueNoise(wx / 2.5, wz / 2.5, 23) - 0.5) * 0.05;
      grit[i] = 0.85 + hash2(i, 17) * 0.15;
      dryness[i] = meadowDry(wx, wz);
      litter[i] = Math.min(1, forestDensity(wx, wz) * 1.25) * 0.8;
      stony[i] = Math.min(1, rockiness(wx, wz) * (0.75 + hash2(i, 21) * 0.4));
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
  // Round 3: grass and flowers bend a little in the wind (vertex shader).
  const tuftMat = sway(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.07);
  const tufts = new THREE.InstancedMesh(tuftGeometry('smooth'), tuftMat, TUFTS);
  tufts.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(TUFTS * 3), 3);
  tufts.receiveShadow = true;
  tufts.frustumCulled = false;
  // No depth writes: the pixel looks outline depth breaks, and a thousand tiny tufts
  // outlined read as dark speckle from above. Drawn after the ground so it can't cover them.
  tuftMat.depthWrite = false;
  tufts.renderOrder = 1;
  const flowerMat = sway(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.07);
  flowerMat.depthWrite = false;
  const flowerGeometry = (kit: Kit): THREE.BufferGeometry => {
    const g = buildGeometry(flower(), kit, 0.12);
    const n = g.getAttribute('position').count;
    const up = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) up[i * 3 + 1] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(up, 3));
    return g;
  };
  const flowers = new THREE.InstancedMesh(flowerGeometry('smooth'), flowerMat, FLOWERS);
  flowers.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(FLOWERS * 3), 3);
  flowers.frustumCulled = false;
  flowers.renderOrder = 2;
  flowers.count = 0;
  // Round 4: tufts and flowers are placed in hash order, so drawing the first share of them
  // thins the meadow evenly.
  let quality: QualityDef = QUALITY.high;
  let fullTufts = 0;
  let fullFlowers = 0;
  const applyQuality = (): void => {
    tufts.count = Math.floor(fullTufts * quality.grass);
    flowers.count = Math.floor(fullFlowers * quality.flowers);
    tufts.visible = tufts.count > 0;
    flowers.visible = flowers.count > 0;
  };
  const rockMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const rocks = new THREE.InstancedMesh(buildGeometry(rock(5), 'smooth'), rockMat, ROCKS);
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  rocks.frustumCulled = false;
  scene.add(tufts, flowers, rocks);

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
  let lastTerr = -1;
  let lastState: SimState | null = null;
  let lastRev = -1;
  let lastRoadRev = -1;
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
    // Roads: a soft disc on every road tile, joined to its road neighbours (diagonals too).
    paved.fill(0);
    const road = roadMask(state);
    const pave = (u: number, v: number, r: number): void => {
      const r2 = r * r;
      for (let y = Math.floor(v - r); y <= Math.ceil(v + r); y++) {
        for (let x = Math.floor(u - r); x <= Math.ceil(u + r); x++) {
          if (x < 0 || y < 0 || x >= N || y >= N) continue;
          const d2 = (x + 0.5 - u) ** 2 + (y + 0.5 - v) ** 2;
          if (d2 > r2) continue;
          paved[y * N + x] = Math.max(paved[y * N + x]!, d2 < r2 * 0.55 ? 1 : 0.55);
        }
      }
    };
    for (const t of state.roads) {
      const tx = t % GRID;
      const ty = (t - tx) / GRID;
      const u = (tx + 0.5) * TEX;
      const v = (ty + 0.5) * TEX;
      pave(u, v, TEX * 0.62);
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]] as const) {
        const nx = tx + dx;
        const ny = ty + dy;
        if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID || !road[ny * GRID + nx]) continue;
        // Skip a diagonal that two straight neighbours already join.
        if (dx && dy && (road[ty * GRID + nx] || road[ny * GRID + tx])) continue;
        for (let k = 1; k < 8; k++) pave(u + dx * TEX * (k / 8), v + dy * TEX * (k / 8), TEX * 0.62);
      }
    }
    // Bare tiles (roads and well-worn paths), for clearing the woods there.
    bare.fill(0);
    for (const t of state.roads) bare[t] = 1;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (wear[y * N + x]! > 0.45) bare[(y >> 2) * GRID + (x >> 2)] = 1;
    ground.bareRev++;

    // Mixed straight in sRGB bytes (no colour conversions per texel: this runs on a build).
    const g = SEASON_GRASS[season];
    const dy = SEASON_DRY[season];
    const d = DIRT[season];
    const rc = ROAD_C[season];
    const lc = LITTER[season];
    const sc = STONY[season];
    const rr = (rc >> 16) & 255, rg = (rc >> 8) & 255, rb = rc & 255;
    const lr = (lc >> 16) & 255, lg = (lc >> 8) & 255, lb = lc & 255;
    const sr = (sc >> 16) & 255, sg = (sc >> 8) & 255, sb = sc & 255;
    const g0r = (g >> 16) & 255, g0g = (g >> 8) & 255, g0b = g & 255;
    const yr = (dy >> 16) & 255, yg = (dy >> 8) & 255, yb = dy & 255;
    const dr = (d >> 16) & 255, dg = (d >> 8) & 255, db = d & 255;
    const land = state.territory ? valleyFor(state.seed) : null;
    const fogged = (reg: number): boolean => reg !== NO_REGION && state.regions[reg]?.revealed === false;
    for (let y = 0; y < N; y++) {
      // The ground plane's v runs from world z = SPAN down to 0, so rows go in flipped.
      let o = (N - 1 - y) * N * 4;
      for (let x = 0; x < N; x++, o += 4) {
        const i = y * N + x;
        const w = wear[i]!;
        const k = bright[i]!;
        const t0 = dryness[i]!;
        let gr = g0r + (yr - g0r) * t0;
        let gg = g0g + (yg - g0g) * t0;
        let gb = g0b + (yb - g0b) * t0;
        const tl = litter[i]!;
        gr += (lr - gr) * tl;
        gg += (lg - gg) * tl;
        gb += (lb - gb) * tl;
        const ts = stony[i]!;
        gr += (sr - gr) * ts;
        gg += (sg - gg) * ts;
        gb += (sb - gb) * ts;
        let r = gr * k;
        let gch = gg * k;
        let b = gb * k;
        if (w > 0) {
          const t = Math.min(1, w * 1.4) * grit[i]!;
          r += (dr - r) * t;
          gch += (dg - gch) * t;
          b += (db - b) * t;
        }
        const pv = paved[i]!;
        if (pv > 0) {
          // Gravel: the road colour with grit, a darker rut along its edge.
          const kk = (pv < 1 ? 0.86 : 1) * (0.9 + (grit[i]! - 0.85) * 1.3);
          r += (rr * kk - r) * pv;
          gch += (rg * kk - gch) * pv;
          b += (rb * kk - b) * pv;
        }
        // 6c, until 6d draws the land: the river, fords and mountains flat on the floor, and the fog darker.
        if (land) {
          const lt = (y >> 2) * GRID + (x >> 2);
          const f = land.flags[lt]!;
          const c = f & FORD ? LAND_C.ford : f & WATER ? LAND_C.water : f & CORE ? LAND_C.core : f & STEEP ? LAND_C.steep : null;
          if (c) {
            const m = f & STEEP && !(f & (WATER | CORE)) ? 0.45 : 0.85;
            r += (c[0] * (0.92 + (grit[i]! - 0.85) * 0.6) - r) * m;
            gch += (c[1] * (0.92 + (grit[i]! - 0.85) * 0.6) - gch) * m;
            b += (c[2] * (0.92 + (grit[i]! - 0.85) * 0.6) - b) * m;
          }
          const reg = land.regionOf[lt]!;
          if (fogged(reg)) {
            r *= 0.5;
            gch *= 0.5;
            b *= 0.55;
          }
        }
        data[o] = Math.min(255, r);
        data[o + 1] = Math.min(255, gch);
        data[o + 2] = Math.min(255, b);
        data[o + 3] = 255;
      }
    }
    texture.needsUpdate = true;

    // Tufts: on grass only, clumped a little (pairs of hashes per candidate). Some carry
    // wildflowers, gathered in drifts on the lusher ground.
    let n = 0;
    let nf = 0;
    const fpal = FLOWER_C[season];
    let fsum = 0;
    for (const [, w] of fpal) fsum += w;
    for (let i = 0; n < TUFTS && i < TUFTS * 3; i++) {
      const x = hash2(i, 31) * SPAN;
      const z = hash2(i, 32) * SPAN;
      const tx = Math.floor(x / TILE);
      const tz = Math.floor(z / TILE);
      if (solid[tz * GRID + tx] || road[tz * GRID + tx]) continue;
      if (wear[Math.floor((z / TILE) * TEX) * N + Math.floor((x / TILE) * TEX)]! > 0.15) continue;
      // Fewer tufts on stony ground.
      if (rockiness(x, z) > 0.5 && hash2(i, 37) < 0.6) continue;
      const s = 0.7 + hash2(i, 33) * 0.8;
      q.setFromAxisAngle(up, hash2(i, 34) * Math.PI * 2);
      // Each tuft takes its patch's colour (lush or straw), a little lighter or darker.
      const t0 = meadowDry(x, z);
      const k = (season === 'winter' ? 0.8 : 0.88) * (0.85 + hash2(i, 36) * 0.3);
      tuftC.setHex(SEASON_GRASS[season]).lerp(dryC.setHex(SEASON_DRY[season]), t0).multiplyScalar(k);
      tufts.setColorAt(n, tuftC);
      tufts.setMatrixAt(n++, m.compose(pos.set(x, terrainHeight(x, z), z), q, scl.set(s, s * (0.8 + hash2(i, 35) * 0.5), s)));
      if (nf < FLOWERS && fsum > 0) {
        const drift = valueNoise(x * 0.06, z * 0.06, 77) * (1 - t0 * 0.6);
        if (hash2(i, 38) < drift * FLOWER_SHARE[season] * 1.6) {
          // One colour per drift, with a few strays.
          let t = (hash2(i, 39) < 0.75 ? valueNoise(x * 0.11, z * 0.11, 79) : hash2(i, 40)) * fsum;
          let c = fpal[0]![0];
          for (const [fc, w] of fpal) {
            if (t < w) {
              c = fc;
              break;
            }
            t -= w;
          }
          flowers.setColorAt(nf, tuftC.setHex(c));
          q.setFromAxisAngle(up, hash2(i, 48) * Math.PI * 2);
          const fs = 0.8 + hash2(i, 49) * 0.5;
          flowers.setMatrixAt(nf++, m.compose(pos.set(x + 0.12, terrainHeight(x, z), z - 0.08), q, scl.set(fs, fs, fs)));
        }
      }
    }
    fullFlowers = nf;
    flowers.instanceMatrix.needsUpdate = true;
    flowers.instanceColor!.needsUpdate = true;
    fullTufts = n;
    applyQuality();
    tufts.instanceMatrix.needsUpdate = true;
    tufts.instanceColor!.needsUpdate = true;

    // Rocks just outside the valley, among the trees (the valley's own boulders are in forest.ts).
    n = 0;
    for (let i = 0; n < ROCKS && i < ROCKS * 8; i++) {
      let x = hash2(i, 41) * SPAN;
      let z = hash2(i, 42) * SPAN;
      const side = Math.floor(hash2(i, 43) * 4);
      const d = -2 - hash2(i, 44) * 14;
      if (side === 0) z = d;
      else if (side === 1) z = SPAN - d;
      else if (side === 2) x = d;
      else x = SPAN - d;
      if (edgeDistance(x, z) < 1 || hash2(i, 47) > 0.35 + rockiness(x, z)) continue;
      const s = 0.6 + hash2(i, 45) * 1.1;
      q.setFromAxisAngle(up, hash2(i, 46) * Math.PI * 2);
      rocks.setMatrixAt(n++, m.compose(pos.set(x, terrainHeight(x, z), z), q, scl.set(s, s, s)));
    }
    rocks.count = n;
    rocks.instanceMatrix.needsUpdate = true;
  };

  const ground: Ground = {
    texture,
    bare,
    bareRev: 0,
    update(state, season) {
      // Repaint only when a path's end (home, work site, gate, keep) or the season changed.
      // Walls and towers come and go in a siege (every breach bumps gridRev); a tuft under a
      // new wall is hidden inside it, and a broken wall's tile just stays bare.
      if (state === lastState && state.gridRev === lastRev && state.roadRev === lastRoadRev && season === lastSeason && state.territoryRev === lastTerr) return;
      lastState = state;
      lastRev = state.gridRev;
      lastRoadRev = state.roadRev;
      lastSeason = season;
      lastTerr = state.territoryRev;
      // 6c: the fog repaints with the regions.
      let key = `${season}|${state.roadRev}|${state.regions.map((r) => (r.revealed ? 1 : 0)).join('')}`;
      for (const b of state.buildings) if (b.kind !== 'wall' && b.kind !== 'tower') key += `|${b.id}:${b.kind}:${b.x},${b.y}`;
      if (key === lastKey) return;
      lastKey = key;
      paint(state, season);
    },
    setQuality(q) {
      quality = q;
      applyQuality();
    },
    setKit(kit) {
      tufts.geometry.dispose();
      rocks.geometry.dispose();
      tufts.geometry = tuftGeometry(kit);
      flowers.geometry.dispose();
      flowers.geometry = flowerGeometry(kit);
      rocks.geometry = buildGeometry(rock(5), kit, 0.18);
    },
  };
  return ground;
}
