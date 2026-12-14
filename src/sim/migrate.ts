// Loading a saved state: bring an older version up to SIM_VERSION, one step
// at a time. Every change to the state's shape adds a step here and a test.

import { BUILDINGS, GRID, RESERVE, SIM_VERSION, START, TILE, TOWER } from './config.ts';
import { clearTrees, placeNodes } from './nodes.ts';
import { freshGeneral } from './state.ts';
import type { Building, ResourceNode, SimState } from './types.ts';
import { useValley } from './land.ts';
import { valleyFor } from './valley.ts';
import { freshRegions, spawnCamps } from './territory.ts';
import { OLD_GRID, OLD_OFFSET } from './raids.ts';

type Obj = Record<string, unknown>;
type Step = (s: Obj) => Obj;

/**
 * Inserts a key right after another, keeping the order a fresh state has:
 * the state hash is taken over the JSON text, so key order matters.
 */
function insertAfter(o: Obj, after: string, key: string, value: unknown): Obj {
  const out: Obj = {};
  for (const k of Object.keys(o)) {
    if (k === key) continue;
    out[k] = o[k];
    if (k === after) out[key] = value;
  }
  if (!(key in out)) out[key] = value;
  return out;
}

/** STEPS[v] turns a version-v state into version v + 1. */
const STEPS: Record<number, Step> = {
  // v1 → v2 (M2): path costs read hp through `pathHp`, refreshed with `pathRev`.
  1: (s) => {
    const out = insertAfter(s, 'gridRev', 'pathRev', 0);
    out.buildings = (s.buildings as Obj[]).map((b) => insertAfter(b, 'cooldown', 'pathHp', b.hp));
    return out;
  },
  // v2 → v3 (M3c round 2): roads, a sorted list of tile indices, and their revision counter.
  2: (s) => insertAfter(insertAfter(s, 'pathRev', 'roads', []), 'roads', 'roadRev', 0),
  // v3 → v4 (M4): the general (in the keep) and his arrows.
  3: (s) => insertAfter(insertAfter(s, 'arrows', 'bolts', []), 'bolts', 'general', freshGeneral()),
  // v4 → v5 (M5): the other goods, resource nodes, builders' reserve; buildings as finished
  // (sites came with v5) with their staff and stores; villagers' trees, errands, homes and hunger.
  4: (s) => {
    let out = s;
    let after = 'stone';
    const add = (key: string, value: unknown): void => {
      out = insertAfter(out, after, key, value);
      after = key;
    };
    add('food', START.food);
    add('ore', 0);
    add('iron', 0);
    add('weapons', 0);
    add('gold', 0);
    add('nodes', placeNodes(s.seed as number));
    add('nodeRev', 0);
    add('reserve', RESERVE);
    out.buildings = (s.buildings as Obj[]).map((b) => {
      const kind = b.kind as Building['kind'];
      let o = insertAfter(b, 'pathHp', 'work', 0);
      o = insertAfter(o, 'work', 'staff', BUILDINGS[kind].workers);
      o = insertAfter(o, 'staff', 'held', 0);
      o = insertAfter(o, 'held', 'fuel', 0);
      return insertAfter(o, 'fuel', 'note', '');
    });
    out.units = (s.units as Obj[]).map((u) => {
      let o = insertAfter(u, 'carry', 'node', -1);
      o = insertAfter(o, 'node', 'dest', -1);
      o = insertAfter(o, 'dest', 'home', -1);
      o = insertAfter(o, 'home', 'hunger', 0);
      // Old woodcutters went to their hut; now they walk to a tree, so they start over.
      if (o.task === 'toWork' || o.task === 'work') o.task = 'idle';
      return o;
    });
    const stats = s.stats as Obj;
    out.stats = { ...stats, villagersLeft: 0, hungryMornings: 0 };
    // Trees under the town's buildings and roads were cleared long ago (their wood is spent).
    const st = out as unknown as SimState;
    for (const b of st.buildings) {
      const size = BUILDINGS[b.kind].size;
      clearTrees(st, b.x, b.y, size, size);
    }
    for (const t of st.roads) clearTrees(st, t % GRID, Math.floor(t / GRID), 1, 1);
    st.nodeRev = 0;
    return out;
  },
  // v5 → v6 (M6): the valley grows from 64 to 128 tiles a side and gets regions. The old town
  // moves OLD_OFFSET tiles in, into the middle; its stone and ore deposits move with it, the
  // trees (and the deposits outside the old valley) come from the new valley's land; every
  // region the town has a building in is claimed and its camp gone; the other camps are manned.
  5: (s) => {
    const O = OLD_OFFSET;
    const M = O * TILE;
    const old = (t: number): number => {
      const x = t % OLD_GRID;
      return (Math.floor(t / OLD_GRID) + O) * GRID + x + O;
    };
    const grid = new Array<number>(GRID * GRID).fill(0);
    (s.grid as number[]).forEach((id, t) => {
      if (id) grid[old(t)] = id;
    });
    const out: Obj = { ...s, grid, gridRev: (s.gridRev as number) + 1, roads: (s.roads as number[]).map(old).sort((a, b) => a - b) };
    out.buildings = (s.buildings as Obj[]).map((b) => ({ ...b, x: (b.x as number) + O, y: (b.y as number) + O }));
    const shift = (o: Obj): Obj => ({ ...o, x: (o.x as number) + M, z: (o.z as number) + M });
    out.units = (s.units as Obj[]).map((u) => {
      const o = insertAfter(shift(u), 'raid', 'camp', -1);
      // Their trees are new ones: woodcutters start over.
      if (o.node !== -1) {
        o.node = -1;
        if (o.task === 'toWork' || o.task === 'work') o.task = 'idle';
      }
      return o;
    });
    out.arrows = (s.arrows as Obj[]).map(shift);
    out.bolts = (s.bolts as Obj[]).map(shift);
    out.raids = (s.raids as Obj[]).map((r) => ({ ...r, region: -1, target: -1, leaving: false }));
    // Nodes: the new valley's trees and outer deposits, the old town's own deposits.
    const valley = valleyFor(s.seed as number);
    useValley(valley);
    const inOld = (t: number): boolean => {
      const x = t % GRID;
      const y = (t - x) / GRID;
      return x >= O && y >= O && x < O + OLD_GRID && y < O + OLD_GRID;
    };
    const fresh = placeNodes(s.seed as number, valley).filter((n) => n.kind === 'tree' || !inOld(n.t));
    const kept = (s.nodes as ResourceNode[]).filter((n) => n.kind !== 'tree').map((n) => ({ ...n, t: old(n.t) }));
    out.nodes = [...fresh, ...kept];
    out.nodeRev = 0;
    // Regions.
    let o2 = insertAfter(out, 'reserve', 'territory', true);
    const regions = freshRegions(valley);
    for (const b of out.buildings as Obj[]) {
      const r = valley.regionOf[(b.y as number) * GRID + (b.x as number)]!;
      regions[r]!.claimed = true;
      if (regions[r]!.camp === 'held') regions[r]!.camp = 'cleared';
    }
    o2 = insertAfter(o2, 'territory', 'regions', regions);
    o2 = insertAfter(o2, 'regions', 'territoryRev', 0);
    const st = o2 as unknown as SimState;
    for (const b of st.buildings) {
      const size = BUILDINGS[b.kind].size;
      clearTrees(st, b.x, b.y, size, size);
    }
    for (const t of st.roads) clearTrees(st, t % GRID, Math.floor(t / GRID), 1, 1);
    st.nodeRev = 0;
    spawnCamps(st);
    return o2;
  },
  // v6 → v7 (M7): the army. No squads yet; units gain their squad and slot; arrows carry their damage.
  6: (s) => {
    const out = insertAfter(s, 'raids', 'squads', []);
    out.units = (s.units as Obj[]).map((u) => insertAfter(insertAfter(u, 'camp', 'squad', -1), 'squad', 'slot', -1));
    out.arrows = (s.arrows as Obj[]).map((a) => insertAfter(a, 'ttl', 'dmg', TOWER.damage));
    return out;
  },
};

/** Migrates a parsed save and returns it as the current state shape (the input may be changed too). */
/** `to` stops early (tests of the older steps). */
export function migrate(raw: unknown, to = SIM_VERSION): SimState {
  let s = raw as Obj;
  let v = s?.version;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) throw new Error(`Not a Lanternfall save (version ${String(v)})`);
  if (v > SIM_VERSION) throw new Error(`This save is from a newer version (${v}) than the game (${SIM_VERSION}).`);
  while (v < to) {
    s = STEPS[v]!(s);
    v++;
    s.version = v;
  }
  return s as unknown as SimState;
}
