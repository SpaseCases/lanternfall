// Round 4 (owner's ask: "a few more details in the town area itself"): yard clutter around the
// town's buildings, placed procedurally from a hash of each building and tile. Houses get
// gardens, woodpiles, laundry lines, goods and the odd well; the woodcutter a log pile and a
// cart; the quarry cut blocks; the keep a little market with stalls, a well and carts; roads
// get lantern posts. Render-only: props sit on free tiles (no building, no road, no worn path)
// and are laid out again when the town's grid, roads or paths change, so building over one
// just clears it. The sim never sees them, so pathing and raids are untouched.
// Buildings pass: a prop never leaves its own tile, and stands on no tile with a tree or a stone
// or ore pile, in front of a door, beside a wall, or beside a main building being raised (its
// scaffold and materials stick out there). tools/clip-check.ts checks whole towns for it.

import { grandOf } from '../../sim/grand.ts';
import * as THREE from 'three';
import { BUILDINGS, GRID, TILE } from '../../sim/config.ts';
import { hash2 } from '../../sim/rng.ts';
import { lampAt } from '../../sim/grid.ts';
import { ruinTiles } from '../../sim/repairs.ts';
import { isField } from '../../sim/fields.ts';
import { roadMask } from '../../sim/roads.ts';
import { depositAt, treePos, treesOn, treeStands } from '../../sim/nodes.ts';
import type { Building, SimState } from '../../sim/types.ts';
import { valleyFor } from '../../sim/valley.ts';
import { modelGeometry } from '../hidden.ts';
import { type Kit, type Part } from '../props.ts';
import type { QualityDef } from '../quality.ts';
import { houseOf, MODELS as BUILT, SEAT_MODELS, type ModelName } from './buildings.ts';
import { at, barrel, blob, box, C, crate, cyl, fence, lanternPost, log, rng, shade, thing } from './kit.ts';
import { centred, disc } from './masonry.ts';
import { hung } from './moving.ts';
import { addLife, createTownMaterials } from './townMaterial.ts';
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
  // Two posts, a line, and washing hung out to dry, each piece clear of the next.
  const cloth = [0xe8e2d2, 0x8a9fb5, 0xb7734d, 0xd9cfa8];
  const p: Part[] = [box(-0.8, 0, 0, 0.08, 1.7, 0.08, C.TIMBER_L), box(0.8, 0, 0, 0.08, 1.7, 0.08, C.TIMBER_L), box(0, 1.62, 0, 1.6, 0.02, 0.03, C.ROPE)];
  ([[-0.56, 0.3, 0.5], [-0.17, 0.36, 0.68], [0.22, 0.3, 0.55], [0.56, 0.28, 0.72]] as const).forEach(([x, w, h], i) => p.push(...hung([box(x, 1.65 - h, 0, w, h, 0.015, cloth[i]!)], 1.65, h, 0.13, i * 0.7)));
  return p;
}

function well(): Part[] {
  // A round stone well with a little roof, a crank and a bucket hanging over the water.
  const p: Part[] = [cyl(0, 0, 0, 0.6, 0.72, C.STONE, 10), cyl(0, 0.72, 0, 0.64, 0.07, C.STONE_L, 10), cyl(0, 0.76, 0, 0.44, 0.04, 0x1e2630, 10)];
  p.push(box(-0.55, 0.7, 0, 0.1, 1.12, 0.1, C.TIMBER), box(0.55, 0.7, 0, 0.1, 1.12, 0.1, C.TIMBER));
  p.push(log(0, 1.4, 0, 0.045, 1.34, C.TIMBER_L, 0, 6));
  p.push(box(0.69, 1.42, 0, 0.04, 0.3, 0.05, C.IRON), box(0.77, 1.675, 0, 0.16, 0.035, 0.035, C.TIMBER_L));
  p.push({ s: 'roof', x: 0, y: 1.8, z: 0, w: 1.4, h: 0.45, d: 1.0, c: C.TILE_D } as Part);
  p.push(cyl(0, 0.95, 0, 0.12, 0.2, 0x6e5034, 6, 1.15), box(0, 1.13, 0, 0.025, 0.3, 0.025, C.ROPE));
  return p;
}

function cart(): Part[] {
  // A two-wheeled hand cart with its shafts down on the ground ahead, loaded with sacks and a
  // barrel. All of it within a metre of the middle, so it never leaves its tile.
  const X = -0.38; // the axle
  const wheel = (z: number): Part[] => [disc(X, 0.4, z, 0.4, 0.07, 0x4e3826, 12), disc(X, 0.4, z + Math.sign(z) * 0.03, 0.09, 0.06, C.IRON, 8)];
  const p: Part[] = [...wheel(-0.56), ...wheel(0.56), log(X, 0.365, 0, 0.035, 1.14, C.IRON, Math.PI / 2, 6)];
  p.push(box(X, 0.45, 0, 1.12, 0.07, 0.94, 0x7a5a3a));
  p.push(box(X, 0.5, 0.45, 1.1, 0.26, 0.05, 0x6e5034), box(X, 0.5, -0.45, 1.1, 0.26, 0.05, 0x6e5034), box(-0.92, 0.5, 0, 0.05, 0.24, 0.86, 0x6e5034));
  // 7b (owner: "the cart hands"): the shafts run under the bed as its rails and slope from the
  // bed's front down to the ground ahead, with a crossbar to pull by.
  const SLOPE = Math.atan2(0.37, 0.72);
  for (const z of [-0.36, 0.36]) {
    p.push(box(X, 0.39, z, 1.16, 0.065, 0.07, C.TIMBER_L));
    p.push(centred({ s: 'box', x: 0.55, z, w: 0.82, h: 0.065, d: 0.065, c: C.TIMBER_L, rz: -SLOPE }, 0.235));
  }
  p.push(box(0.9, 0.0, 0, 0.07, 0.07, 0.86, C.TIMBER_L));
  const load = [blob(-0.68, 0.5, -0.2, 0.38, 0.34, 0.36, 0xc8b48a), blob(-0.68, 0.5, 0.2, 0.38, 0.3, 0.36, 0xbfa87c), blob(-0.28, 0.5, 0.24, 0.36, 0.28, 0.32, 0xc0aa80)];
  return [...thing(p), ...load.flatMap((q) => thing([q])), ...barrel(-0.12, -0.14, 0.5).map((q) => ({ ...q, y: q.y + 0.52 }))];
}

function stall(): Part[] {
  // A market stall: counter, four posts, a striped awning, baskets of goods on the counter and
  // a crate and a barrel kept behind it.
  const p: Part[] = [box(0, 0, 0.18, 1.36, 0.85, 0.5, 0x7a5a3a), box(0, 0.85, 0.18, 1.5, 0.05, 0.62, C.TIMBER_L)];
  for (const [x, z] of [[-0.8, -0.3], [0.8, -0.3], [-0.8, 0.6], [0.8, 0.6]] as const) p.push(box(x, 0, z, 0.08, z < 0 ? 2.0 : 1.78, 0.08, C.TIMBER));
  // Striped awning, sloping toward the front (+z), over a rail at the back and the front.
  p.push(box(0, 1.9, -0.3, 1.52, 0.07, 0.06, C.TIMBER), box(0, 1.68, 0.6, 1.52, 0.07, 0.06, C.TIMBER));
  for (let i = 0; i < 6; i++) p.push(centred({ s: 'box', x: -0.71 + i * 0.284, z: 0.15, w: 0.284, h: 0.04, d: 1.3, c: i % 2 ? 0xe9e0c8 : 0xa8352a, rx: 0.24 }, 1.9));
  const goods = [0xc94a2e, 0xd9a73a, 0x7a9a3c, 0x8a5a9a];
  for (let i = 0; i < 4; i++) p.push(...thing([cyl(-0.51 + i * 0.34, 0.9, 0.2, 0.13, 0.08, C.ROPE, 8, 1.15), blob(-0.51 + i * 0.34, 0.92, 0.2, 0.23, 0.14, 0.23, goods[i]!)]));
  p.push(...crate(0.42, -0.62, 0.4), ...barrel(-0.4, -0.62, 0.5));
  return p;
}

function goods(): Part[] {
  // Barrels, crates and sacks by a door.
  return [...barrel(-0.35, -0.2), ...barrel(0.1, -0.35, 0.55), ...crate(0.45, 0.2, 0.48, 0.3), ...crate(0.45, 0.2, 0.36, 0.7, 0.48), ...thing([blob(-0.36, -0.03, 0.3, 0.42, 0.34, 0.36, 0xc8b48a)]), ...thing([blob(0.0, -0.03, 0.5, 0.38, 0.3, 0.34, 0xb8a27a)])];
}

function logPile(): Part[] {
  // Felled trunks stacked 3-2-1 between stakes, and a chopping block in front. 7b (owner: "the
  // end of the logs"): the cut ends stand on both ends of each log, just proud of it, the rows
  // nest in the grooves below, and the stakes hold the bottom row.
  const p: Part[] = [];
  const r = rng(7);
  const Z = -0.25;
  let y = 0;
  for (const [n, off] of [[3, 0], [2, 0.2], [1, 0.4]] as const) {
    for (let i = 0; i < n; i++) {
      const z = Z - 0.4 + off + i * 0.4;
      p.push(log(0, y, z, 0.2, 1.7, shade(C.LOG, 0.85 + r() * 0.25), 0, 8));
      for (const x of [-0.86, 0.86]) p.push(log(x, y + 0.03, z, 0.17, 0.03, C.LOG_END, 0, 8));
    }
    y += 0.33;
  }
  for (const x of [-0.6, 0.6]) for (const s of [-1, 1]) p.push(box(x, 0, Z + s * 0.64, 0.08, 0.9, 0.08, C.TIMBER_L));
  p.push(...thing([cyl(0.1, 0, 0.72, 0.2, 0.4, 0x5a4330, 8), cyl(0.1, 0.4, 0.72, 0.18, 0.02, C.LOG_END, 8)]));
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

/** The eight tiles round one, in order. */
const AROUND = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]] as const;
/** Metres kept free in front of a door. */
const DOOR_ROOM = 1.2;
/** Metres from a prop's tile to a tree's middle: the trunk and its root flare. */
const TREE_ROOM = 0.35;

/** The tiles in front of a building's doors, as it's drawn once it's finished. */
function doorTiles(b: Building, out: Uint8Array): void {
  const name = b.kind === 'keep' ? SEAT_MODELS[b.grade] : b.kind === 'house' ? houseOf(b.id) : grandOf(b) ? `${b.kind}Grand` : b.kind;
  const model = BUILT[name as ModelName] as { parts: Part[] } | undefined;
  if (!model) return;
  const half = (BUILDINGS[b.kind].size * TILE) / 2;
  const ry = b.kind === 'keep' ? 0 : (b.turn * Math.PI) / 2;
  for (const d of model.parts) {
    if (!d.door) continue;
    // Along the door's face and out from it, in the model's space, then turned into the town.
    const a = (d.ry ?? 0) + ry;
    const x = b.x * TILE + half + d.x * Math.cos(ry) + d.z * Math.sin(ry);
    const z = b.y * TILE + half - d.x * Math.sin(ry) + d.z * Math.cos(ry);
    for (const side of [-1, 0, 1]) {
      for (const far of [0.4, DOOR_ROOM]) {
        const px = x + Math.cos(a) * side * d.w * 0.5 + Math.sin(a) * far;
        const pz = z - Math.sin(a) * side * d.w * 0.5 + Math.cos(a) * far;
        const tx = Math.floor(px / TILE);
        const ty = Math.floor(pz / TILE);
        if (tx >= 0 && ty >= 0 && tx < GRID && ty < GRID) out[ty * GRID + tx] = 1;
      }
    }
  }
}

/** Round 5: how wide each prop is to walk round (metres, a circle on its centre). */
const BLOCK: Record<PropName, number> = {
  woodpile: 0.7, garden: 0.85, laundry: 0.35, well: 0.75, cart: 0.95, stall: 0.95, goods: 0.5,
  logPile: 0.85, stoneBlocks: 0.7, hay: 0.55, post: 0.16,
};

export function createTownProps(scene: THREE.Scene): TownProps {
  const materials = createTownMaterials();
  const meshes = new Map<PropName, THREE.InstancedMesh>();
  /** Each prop's reach from its middle: x0, x1, z0, z1 (so it can be kept inside its tile). */
  const reach = new Map<PropName, [number, number, number, number]>();
  for (const k of NAMES) {
    const mesh = new THREE.InstancedMesh(modelGeometry(MODELS[k](), 'smooth'), undefined, CAP);
    addLife(mesh.geometry, CAP);
    mesh.material = materials.of(mesh.geometry);
    mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox!;
    reach.set(k, [min.x, max.x, min.z, max.z]);
    mesh.castShadow = k !== 'post';
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.name = `prop:${k}`; // the clip check reads which prop an instance is
    scene.add(mesh);
    meshes.set(k, mesh);
  }
  const lights: THREE.Vector3[] = [];
  let block: number[] = [];
  let obstacles = new Float32Array(0);
  let obstacleRev = 0;
  let frac = 1;
  let lastKey = '';
  let lastNodes = -1;
  /** The tiles props stand on. */
  let spots: number[] = [];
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
    for (const t of ruinTiles(state)) used[t] = 1; // 7r: nothing stands in a burnt shell or rubble
    spots = [];
    const standing = new Set<number>();
    const valley = state.territory ? valleyFor(state.seed) : null;
    /** A tree on this tile, or one on the next whose trunk reaches over. */
    const tree = (tx: number, ty: number): boolean => {
      for (let y = ty - 1; y <= ty + 1; y++) {
        for (let x = tx - 1; x <= tx + 1; x++) {
          for (const k of treesOn(state, y * GRID + x)) {
            const n = state.nodes[k]!;
            if (!treeStands(n)) continue;
            const at = treePos(n, valley);
            if (Math.abs(at.x - (tx + 0.5) * TILE) < TILE / 2 + TREE_ROOM && Math.abs(at.z - (ty + 0.5) * TILE) < TILE / 2 + TREE_ROOM) return true;
          }
        }
      }
      return false;
    };
    /** A tile with room: no building, road, prop, or (unless it's the keep's market square) worn path. */
    const free = (tx: number, ty: number, onWorn = false): boolean => {
      if (tx < 1 || ty < 1 || tx >= GRID - 1 || ty >= GRID - 1) return false;
      const t = ty * GRID + tx;
      return state.grid[t] === 0 && !road[t] && !isField(state, t) && (onWorn || !bare[t]) && !used[t] && !depositAt(state, t) && !tree(tx, ty);
    };
    /**
     * Where people walk through and a prop would plug the way: the open tiles round this one fall
     * into two groups or more (an alley, a corner between a house and another prop).
     */
    const alley = (tx: number, ty: number): boolean => {
      const shut = (k: number): boolean => {
        const [dx, dy] = AROUND[k % 8]!;
        const x = tx + dx;
        const y = ty + dy;
        return (state.grid[y * GRID + x] !== 0 && !lampAt(state, x, y)) || standing.has(y * GRID + x);
      };
      let groups = 0;
      for (let k = 0; k < 8; k++) if (shut(k) && !shut(k + 1)) groups++;
      return groups > 1;
    };
    const put = (k: PropName, tx: number, ty: number, ry: number, dx = 0, dz = 0): void => {
      // The quality setting thins the clutter by a stable hash, so the same props stay.
      if (hash2(tx * 131 + ty, 9001) > frac) return;
      const mesh = meshes.get(k)!;
      if (mesh.count >= CAP) return;
      // The jitter stops where the turned prop would leave its tile.
      const [x0, x1, z0, z1] = reach.get(k)!;
      const cs = Math.cos(ry);
      const sn = Math.sin(ry);
      const xs = [x0 * cs + z0 * sn, x0 * cs + z1 * sn, x1 * cs + z0 * sn, x1 * cs + z1 * sn];
      const zs = [z0 * cs - x0 * sn, z1 * cs - x0 * sn, z0 * cs - x1 * sn, z1 * cs - x1 * sn];
      const room = TILE / 2 - 0.01;
      const fit = (d: number, v: number[]): number => {
        const lo = -room - Math.min(...v);
        const hi = room - Math.max(...v);
        return lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, d));
      };
      const x = (tx + 0.5) * TILE + fit(dx, xs);
      const z = (ty + 0.5) * TILE + fit(dz, zs);
      q.setFromAxisAngle(up, ry);
      mesh.setMatrixAt(mesh.count++, m.compose(p.set(x, terrainHeight(x, z) - 0.03, z), q, one));
      used[ty * GRID + tx] = 1;
      spots.push(ty * GRID + tx);
      standing.add(ty * GRID + tx);
      block.push(x, z, BLOCK[k]);
      if (k === 'post') lights.push(new THREE.Vector3(x, terrainHeight(x, z) + 1.95, z));
    };
    const buildings = [...state.buildings].sort((a, b) => a.id - b.id);
    for (const b of buildings) {
      doorTiles(b, used);
      // Walls are drawn as straight runs, up to most of a tile off their tiles, with steps up the inside.
      if (b.kind !== 'wall' && !(b.kind === 'keep' && b.work > 0)) continue;
      const size = BUILDINGS[b.kind].size;
      for (let ty = b.y - 1; ty <= b.y + size; ty++) for (let tx = b.x - 1; tx <= b.x + size; tx++) if (tx >= 0 && ty >= 0 && tx < GRID && ty < GRID) used[ty * GRID + tx] = 1;
    }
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
        if (!free(tx, ty, market) || alley(tx, ty)) continue;
        const k = picks[Math.floor(hash2(b.id * 7 + n, 9102) * Math.min(picks.length, n === 0 ? 2 : picks.length))] as PropName;
        // Face the building (the long side toward it), with a little jitter.
        const cx = b.x + size / 2 - 0.5;
        const cy = b.y + size / 2 - 0.5;
        const ry = Math.round(Math.atan2(tx - cx, ty - cy) / (Math.PI / 2)) * (Math.PI / 2) + (hash2(tx, ty + 9103) - 0.5) * 0.3;
        put(k, tx, ty, ry, (hash2(tx, ty + 9104) - 0.5) * 0.4, (hash2(tx, ty + 9105) - 0.5) * 0.4);
        n++;
      }
    }
    // 7i: the road lantern posts went: the villagers' lamp posts are real lights now (the towers see by them).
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
      const keep = state.buildings.find((b) => b.kind === 'keep');
      const key = `${state.gridRev}|${state.roadRev}|${bareRev}|${keep ? `${keep.grade}${keep.work > 0 ? 'r' : ''}` : ''}`;
      const same = state === lastState && key === lastKey;
      if (same && state.nodeRev === lastNodes) return;
      lastNodes = state.nodeRev;
      // Trees fall all day; only one planted under a prop moves the props.
      if (same && !spots.some((t) => treesOn(state, t).some((k) => treeStands(state.nodes[k]!)))) return;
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
        mesh.geometry = modelGeometry(MODELS[k](), kit, 0.1);
        addLife(mesh.geometry, CAP);
        mesh.material = materials.of(mesh.geometry);
      }
    },
  };
}
