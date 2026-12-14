// Loading a saved state: bring an older version up to SIM_VERSION, one step
// at a time. Every change to the state's shape adds a step here and a test.

import { SIM_VERSION } from './config.ts';
import { freshGeneral } from './state.ts';
import type { SimState } from './types.ts';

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
