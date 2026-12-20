// Round 4 (owner's ask: "a few more details in the town area itself"): yard clutter around the
// town's buildings, placed procedurally from a hash of each building and tile. Houses get
// gardens, woodpiles, laundry lines, goods and the odd well; the woodcutter a log pile and a
// cart; the quarry cut blocks; the keep a little market with stalls, a well and carts; roads
// get lantern posts. Render-only: props sit on free tiles (no building, no road, no worn path)
// and are laid out again when the town's grid, roads or paths change, so building over one
// just clears it. The sim never sees them, so pathing and raids are untouched.

import * as THREE from 'three';
import { BUILDINGS, GRID, TILE } from '../../sim/config.ts';
import { hash2 } from '../../sim/rng.ts';
import { roadMask } from '../../sim/roads.ts';
import type { SimState } from '../../sim/types.ts';
import { buildGeometry, type Kit, type Part } from '../props.ts';
import type { QualityDef } from '../quality.ts';
import { at, barrel, blob, box, C, crate, cyl, fence, lanternPost, log, rng, shade } from './kit.ts';
import { terrainHeight } from './terrain.ts';

// ---------- models (each fits in a 2 m tile, built around the origin) ----------

function woodpile(): Part[] {
  // Split firewood stacked between two stakes, under a plank roof. 7b (owner: "roof and wood
  // spacing"): the logs nest in the grooves of the row below (6 and 5 a row, touching), the
  // outer ones against the stakes, and the roof lies on a beam across the stake tops.
  const R = 0.1;
  const STEP = 0.195;
  const STAKE = 2.5 * STEP + R + 0.04;
  const p: Part[] = [box(-STAKE, 0, 0, 0.08, 1.15, 0.08, C.TIMBER_L), box(STAKE, 0, 0, 0.08, 1.15, 0.08, C.TIMBER_L)];
  const r = rng(5);
  for (let row = 0; row < 5; row++) {
    const n = row % 2 ? 5 : 6;
    for (let i = 0; i < n; i++) {
      p.push(log(-((n - 1) / 2) * STEP + i * STEP, row * 0.17, 0, R, 0.6, shade(C.LOG, 0.85 + r() * 0.3), Math.PI / 2, 5));
    }
  }
  p.push(box(0, 1.15, 0, 2 * STAKE + 0.12, 0.08, 0.1, C.TIMBER));
  p.push({ s: 'box', x: 0, y: 1.23, z: 0, w: 2 * STAKE + 0.3, h: 0.04, d: 0.8, c: shade(C.TIMBER, 0.85), rx: 0.1 } as Part);
  return p;
}

function garden(): Part[] {
  // A dug bed with rows of greens behind a low wattle fence on two sides.
  const p: Part[] = [box(0, 0, 0, 1.5, 0.1, 1.1, C.SOIL)];
  const r = rng(11);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 4; i++) p.push(blob(-0.55 + i * 0.36, 0.06, -0.35 + row * 0.35, 0.26, 0.2 + r() * 0.08, 0.26, shade(0x5e8a3c, 0.8 + r() * 0.35)));
  }
  p.push(...fence(-0.8, 0.8, 0.65, 0.55), ...at(fence(-0.55, 0.55, 0, 0.55), -0.85, 0, Math.PI / 2));
  return p;
}

function laundry(): Part[] {
  // Two posts, a line, and washing hung out to dry.
  const cloth = [0xe8e2d2, 0x8a9fb5, 0xb7734d, 0xd9cfa8];
  const p: Part[] = [box(-0.8, 0, 0, 0.08, 1.7, 0.08, C.TIMBER_L), box(0.8, 0, 0, 0.08, 1.7, 0.08, C.TIMBER_L), box(0, 1.62, 0, 1.6, 0.02, 0.02, C.ROPE)];
  [-0.5, -0.12, 0.25, 0.55].forEach((x, i) => p.push(box(x, 1.62 - (0.5 + (i % 2) * 0.15), 0, 0.3 + (i % 2) * 0.08, 0.5 + (i % 2) * 0.15, 0.02, cloth[i]!)));
  return p;
}

function well(): Part[] {
  // A round stone well with a little roof, a crank and a bucket.
  const p: Part[] = [cyl(0, 0, 0, 0.6, 0.72, C.STONE, 10), cyl(0, 0.72, 0, 0.62, 0.06, C.STONE_L, 10), cyl(0, 0.6, 0, 0.45, 0.13, 0x1e2630, 10)];
  p.push(box(-0.55, 0.7, 0, 0.1, 1.1, 0.1, C.TIMBER), box(0.55, 0.7, 0, 0.1, 1.1, 0.1, C.TIMBER));
  p.push(log(0, 1.35, 0, 0.05, 1.2, C.TIMBER_L));
  p.push({ s: 'roof', x: 0, y: 1.78, z: 0, w: 1.4, h: 0.45, d: 1.0, c: C.TILE_D } as Part);
  p.push(cyl(0.18, 0.78, 0.38, 0.11, 0.2, 0x6e5034, 6), box(0.18, 0.98, 0.38, 0.02, 0.38, 0.02, C.ROPE));
  return p;
}

function cart(): Part[] {
  // A two-wheeled cart with shafts down to the ground and a load of sacks and a barrel.
  const wheel = (z: number): Part => ({ s: 'cyl', x: -0.1, y: 0, z, w: 0.82, h: 0.08, d: 0.82, c: 0x4e3826, n: 10, rx: Math.PI / 2 });
  const p: Part[] = [wheel(-0.58), wheel(0.58), log(-0.1, 0.36, 0, 0.04, 1.2, C.IRON, Math.PI / 2, 5)];
  p.push(box(0, 0.42, 0, 1.3, 0.1, 1.0, 0x7a5a3a), box(0, 0.52, 0.48, 1.3, 0.25, 0.05, 0x6e5034), box(0, 0.52, -0.48, 1.3, 0.25, 0.05, 0x6e5034), box(-0.63, 0.52, 0, 0.05, 0.25, 1.0, 0x6e5034));
  // 7b (owner: "the cart hands"): the shafts run under the bed as its rails and slope from the
  // bed's front down to the ground ahead, with a crossbar to pull by. (A part tipped past 0.1
  // rad sits at y + w / 2, so y is the slope's middle minus half its length.)
  const SLOPE = Math.atan2(0.35, 0.9);
  for (const z of [-0.36, 0.36]) {
    p.push(box(0.05, 0.35, z, 1.2, 0.07, 0.07, C.TIMBER_L));
    p.push({ s: 'box', x: 1.1, y: 0.21 - 0.5, z, w: 1.0, h: 0.07, d: 0.07, c: C.TIMBER_L, rz: -SLOPE } as Part);
  }
  p.push(box(1.5, 0, 0, 0.07, 0.07, 0.84, C.TIMBER_L));
  p.push(blob(-0.25, 0.5, -0.2, 0.42, 0.34, 0.36, 0xc8b48a), blob(0.1, 0.5, 0.15, 0.4, 0.32, 0.36, 0xbfa87c), ...at(barrel(0, 0, 0.5), 0.35, -0.2).map((q) => ({ ...q, y: q.y + 0.5 })));
  return p;
}

function stall(): Part[] {
  // A market stall: counter, four posts, a striped awning and goods.
  const p: Part[] = [box(0, 0, 0.1, 1.5, 0.85, 0.6, 0x7a5a3a), box(0, 0.85, 0.1, 1.6, 0.05, 0.7, C.TIMBER_L)];
  for (const [x, z] of [[-0.75, -0.3], [0.75, -0.3], [-0.75, 0.5], [0.75, 0.5]] as const) p.push(box(x, 0, z, 0.08, z < 0 ? 2.0 : 1.75, 0.08, C.TIMBER));
  // Striped awning, sloping toward the front (+z).
  for (let i = 0; i < 6; i++) {
    p.push({ s: 'box', x: -0.7 + i * 0.28, y: 1.88 - 0.14, z: 0.1, w: 0.28, h: 0.04, d: 1.05, c: i % 2 ? 0xe9e0c8 : 0xa8352a, rx: 0.24 } as Part);
  }
  const goods = [0xc94a2e, 0xd9a73a, 0x7a9a3c, 0x8a5a9a];
  for (let i = 0; i < 4; i++) p.push(blob(-0.5 + i * 0.33, 0.9, 0.15, 0.26, 0.14, 0.3, goods[i]!));
  p.push(...crate(0.95, -0.15, 0.4), ...barrel(-1.0, -0.1, 0.5));
  return p;
}

function goods(): Part[] {
  // Barrels, crates and sacks by a door.
  return [...barrel(-0.35, -0.2), ...barrel(0.1, -0.35, 0.55), ...crate(0.45, 0.2, 0.48, 0.3), ...crate(0.45, 0.2, 0.36, 0.7, 0.48), blob(-0.3, 0, 0.35, 0.42, 0.34, 0.36, 0xc8b48a), blob(0.0, 0, 0.45, 0.38, 0.3, 0.34, 0xb8a27a)];
}

function logPile(): Part[] {
  // Felled trunks stacked 3-2-1 between stakes, and a chopping block. 7b (owner: "the end of
  // the logs"): the cut ends stand on both ends of each log, just proud of it (they lay flat on
  // the ground before), the rows nest in the grooves below, and the stakes hold the bottom row.
  const p: Part[] = [];
  const r = rng(7);
  let y = 0;
  for (const [n, off] of [[3, 0], [2, 0.21], [1, 0.42]] as const) {
    for (let i = 0; i < n; i++) {
      const z = -0.42 + off + i * 0.42;
      p.push(log(0, y, z, 0.2, 1.7, shade(C.LOG, 0.85 + r() * 0.25), 0, 8));
      for (const x of [-0.86, 0.86]) p.push(log(x, y + 0.03, z, 0.17, 0.03, C.LOG_END, 0, 8));
    }
    y += 0.335;
  }
  for (const x of [-0.6, 0.6]) p.push(box(x, 0, -0.665, 0.08, 0.9, 0.08, C.TIMBER_L), box(x, 0, 0.665, 0.08, 0.9, 0.08, C.TIMBER_L));
  p.push(cyl(-1.1, 0, 0.5, 0.22, 0.4, 0x5a4330, 7), cyl(-1.1, 0.4, 0.5, 0.2, 0.02, C.LOG_END, 7)); // clear of the log ends
  return p;
}

function stoneBlocks(): Part[] {
  // Cut blocks stacked for hauling, and a few rough ones.
  const r = rng(13);
  const p: Part[] = [];
  for (let i = 0; i < 3; i++) p.push(box(-0.45 + i * 0.45, 0, -0.2, 0.42, 0.3, 0.6, shade(C.CUT, 0.85 + r() * 0.25)));
  for (let i = 0; i < 2; i++) p.push(box(-0.22 + i * 0.45, 0.3, -0.2, 0.42, 0.3, 0.6, shade(C.CUT, 0.85 + r() * 0.25)));
  p.push(blob(0.55, -0.05, 0.45, 0.5, 0.35, 0.45, C.ROCK), blob(-0.4, -0.05, 0.5, 0.4, 0.28, 0.38, C.ROCK_D));
  return p;
}

function hay(): Part[] {
  return [box(0, 0, 0, 0.9, 0.45, 0.5, C.HAY), box(0.15, 0.45, 0.05, 0.9, 0.45, 0.5, shade(C.HAY, 0.92), 0.3), box(0, 0.2, 0, 0.92, 0.04, 0.52, C.ROPE)];
}

function post(): Part[] {
  return lanternPost(0, 0, 2.1);
}

/** 7b: exported for the asset viewer (src/dev/catalog.ts). */
export const MODELS = { woodpile, garden, laundry, well, cart, stall, goods, logPile, stoneBlocks, hay, post } as const;
type PropName = keyof typeof MODELS;
const NAMES = Object.keys(MODELS) as PropName[];
/** What each kind of building gathers around it (picked by hash, first ones likelier). */
const YARD: Record<string, PropName[]> = {
  house: ['garden', 'woodpile', 'goods', 'laundry', 'hay'],
  woodcutter: ['logPile', 'cart', 'woodpile'],
  quarry: ['stoneBlocks', 'cart', 'goods'],
  keep: ['stall', 'stall', 'well', 'cart', 'goods', 'stall', 'hay'],
};
const PER_BUILDING: Record<string, number> = { house: 3, woodcutter: 3, quarry: 3, keep: 9 };
/** How far out (tiles) each kind looks for room; the keep's market spreads over its worn square. */
const REACH: Record<string, number> = { house: 2, woodcutter: 2, quarry: 2, keep: 4 };
const CAP = 512;

export interface TownProps {
  update(state: SimState, bare: Uint8Array, bareRev: number): void;
  setKit(kit: Kit): void;
  setQuality(q: QualityDef): void;
  /** Night glow points of the lantern posts. */
  lights: THREE.Vector3[];
  /** How many props are standing (for the dev hook). */
  count(): number;
  /** Round 5: circles units walk round, flat [x, z, r, ...]; `obstacleRev` changes with them. */
  obstacles: Float32Array;
  obstacleRev: number;
}

/** Round 5: how wide each prop is to walk round (metres, a circle on its centre). */
const BLOCK: Record<PropName, number> = {
  woodpile: 0.7, garden: 0.85, laundry: 0.35, well: 0.75, cart: 0.95, stall: 0.95, goods: 0.5,
  logPile: 0.85, stoneBlocks: 0.7, hay: 0.55, post: 0.16,
};

export function createTownProps(scene: THREE.Scene): TownProps {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const meshes = new Map<PropName, THREE.InstancedMesh>();
  for (const k of NAMES) {
    const mesh = new THREE.InstancedMesh(buildGeometry(MODELS[k](), 'smooth'), mat, CAP);
    mesh.castShadow = k !== 'post';
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
    meshes.set(k, mesh);
  }
  const lights: THREE.Vector3[] = [];
  let block: number[] = [];
  let obstacles = new Float32Array(0);
  let obstacleRev = 0;
  let frac = 1;
  let lastKey = '';
  let lastState: SimState | null = null;
  let lastBare: Uint8Array | null = null;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);

  const layout = (state: SimState, bare: Uint8Array): void => {
    for (const mesh of meshes.values()) mesh.count = 0;
    lights.length = 0;
    block = [];
    const road = roadMask(state);
    const used = new Uint8Array(GRID * GRID);
    /** A tile with room: no building, road, prop, or (unless it's the keep's market square) worn path. */
    const free = (tx: number, ty: number, onWorn = false): boolean => {
      if (tx < 1 || ty < 1 || tx >= GRID - 1 || ty >= GRID - 1) return false;
      const t = ty * GRID + tx;
      return state.grid[t] === 0 && !road[t] && (onWorn || !bare[t]) && !used[t];
    };
    const put = (k: PropName, tx: number, ty: number, ry: number, dx = 0, dz = 0): void => {
      // The quality setting thins the clutter by a stable hash, so the same props stay.
      if (hash2(tx * 131 + ty, 9001) > frac) return;
      const mesh = meshes.get(k)!;
      if (mesh.count >= CAP) return;
      const x = (tx + 0.5) * TILE + dx;
      const z = (ty + 0.5) * TILE + dz;
      q.setFromAxisAngle(up, ry);
      mesh.setMatrixAt(mesh.count++, m.compose(p.set(x, terrainHeight(x, z) - 0.03, z), q, one));
      used[ty * GRID + tx] = 1;
      block.push(x, z, BLOCK[k]);
      if (k === 'post') lights.push(new THREE.Vector3(x, terrainHeight(x, z) + 1.95, z));
    };
    const buildings = [...state.buildings].sort((a, b) => a.id - b.id);
    for (const b of buildings) {
      const list = YARD[b.kind];
      if (!list) continue;
      const size = BUILDINGS[b.kind].size;
      // The rings of tiles around the footprint, nearest ring first, each in a hashed order.
      const ring: [number, number][] = [];
      for (let d = 1; d <= REACH[b.kind]!; d++) {
        const layer: [number, number][] = [];
        for (let ty = b.y - d; ty <= b.y + size - 1 + d; ty++) {
          for (let tx = b.x - d; tx <= b.x + size - 1 + d; tx++) {
            if (tx > b.x - d && tx < b.x + size - 1 + d && ty > b.y - d && ty < b.y + size - 1 + d) continue;
            layer.push([tx, ty]);
          }
        }
        layer.sort((a, c) => hash2(b.id * 97 + a[0], a[1] + 5) - hash2(b.id * 97 + c[0], c[1] + 5));
        ring.push(...layer);
      }
      const market = b.kind === 'keep';
      let n = 0;
      const want = PER_BUILDING[b.kind] ?? 1;
      // One house in four has its own well.
      const picks = b.kind === 'house' && hash2(b.id, 9101) < 0.25 ? ['well', ...list] : list;
      for (const [tx, ty] of ring) {
        if (n >= want) break;
        if (!free(tx, ty, market)) continue;
        const k = picks[Math.floor(hash2(b.id * 7 + n, 9102) * Math.min(picks.length, n === 0 ? 2 : picks.length))] as PropName;
        // Face the building (the long side toward it), with a little jitter.
        const cx = b.x + size / 2 - 0.5;
        const cy = b.y + size / 2 - 0.5;
        const ry = Math.round(Math.atan2(tx - cx, ty - cy) / (Math.PI / 2)) * (Math.PI / 2) + (hash2(tx, ty + 9103) - 0.5) * 0.3;
        put(k, tx, ty, ry, (hash2(tx, ty + 9104) - 0.5) * 0.4, (hash2(tx, ty + 9105) - 0.5) * 0.4);
        n++;
      }
    }
    // Lantern posts along the roads: about one road tile in five, on a free tile beside it.
    for (let t = 0; t < road.length; t++) {
      if (!road[t]) continue;
      const tx = t % GRID;
      const ty = Math.floor(t / GRID);
      if (hash2(tx, ty + 9201) > 0.25) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        if (!free(tx + dx, ty + dy)) continue;
        // At the edge of that tile next to the road.
        put('post', tx + dx, ty + dy, 0, -dx * 0.75, -dy * 0.75);
        break;
      }
    }
    for (const mesh of meshes.values()) {
      mesh.instanceMatrix.needsUpdate = true;
      // An empty instanced mesh would still cost a draw call (and one in the shadow pass).
      mesh.visible = mesh.count > 0;
    }
    obstacles = new Float32Array(block);
    obstacleRev++;
  };

  return {
    lights,
    get obstacles() {
      return obstacles;
    },
    get obstacleRev() {
      return obstacleRev;
    },
    count: () => [...meshes.values()].reduce((a, mesh) => a + mesh.count, 0),
    update(state, bare, bareRev) {
      const key = `${state.gridRev}|${state.roadRev}|${bareRev}`;
      if (state === lastState && key === lastKey) return;
      lastState = state;
      lastKey = key;
      lastBare = bare;
      layout(state, bare);
    },
    setQuality(qd) {
      frac = qd.townProps;
      if (lastState && lastBare) layout(lastState, lastBare);
    },
    setKit(kit) {
      for (const k of NAMES) {
        const mesh = meshes.get(k)!;
        mesh.geometry.dispose();
        mesh.geometry = buildGeometry(MODELS[k](), kit, 0.1);
      }
    },
  };
}
