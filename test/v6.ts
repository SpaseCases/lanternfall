// M6 test helpers: the older save tests build a save from a current (v6) town, so they take
// the v6 parts out before migrating it up to v5, then put them back the way a v6 state lays
// them out (key order matters to the state hash).
import type { SimState } from '../src/sim/types.ts';

type Obj = Record<string, unknown>;

/** Removes M6's keys from a JSON copy of a state. */
export function stripV6(o: Obj): Obj {
  delete o.territory;
  delete o.regions;
  delete o.territoryRev;
  for (const u of o.units as Obj[]) delete u.camp;
  for (const r of o.raids as Obj[]) {
    delete r.region;
    delete r.target;
    delete r.leaving;
  }
  return o;
}

function after(o: Obj, key: string, add: Obj): Obj {
  const out: Obj = {};
  for (const k of Object.keys(o)) {
    out[k] = o[k];
    if (k === key) Object.assign(out, add);
  }
  return out;
}

/** Puts M6's keys back on a state migrated to v5, copied from `a` (the town it came from). */
export function addV6(b: SimState, a: SimState): SimState {
  let o = after(b as unknown as Obj, 'reserve', { territory: a.territory, regions: structuredClone(a.regions), territoryRev: a.territoryRev });
  o.units = (o.units as Obj[]).map((u, i) => after(u, 'raid', { camp: a.units[i]?.camp ?? -1 }));
  o.raids = (o.raids as Obj[]).map((r) => ({ ...r, region: -1, target: -1, leaving: false }));
  o.version = a.version;
  return o as unknown as SimState;
}
