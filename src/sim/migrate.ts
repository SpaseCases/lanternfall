// Loading a saved state: bring an older version up to SIM_VERSION, one step
// at a time. Every change to the state's shape adds a step here and a test.

import { BUILDINGS, GRID, RESERVE, SIM_VERSION, START } from './config.ts';
import { clearTrees, placeNodes } from './nodes.ts';
import { freshGeneral } from './state.ts';
import type { Building, SimState } from './types.ts';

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
};

/** Migrates a parsed save and returns it as the current state shape (the input may be changed too). */
export function migrate(raw: unknown): SimState {
  let s = raw as Obj;
  let v = s?.version;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) throw new Error(`Not a Lanternfall save (version ${String(v)})`);
  if (v > SIM_VERSION) throw new Error(`This save is from a newer version (${v}) than the game (${SIM_VERSION}).`);
  while (v < SIM_VERSION) {
    s = STEPS[v]!(s);
    v++;
    s.version = v;
  }
  return s as unknown as SimState;
}
