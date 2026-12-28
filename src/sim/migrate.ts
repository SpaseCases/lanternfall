// Loading a saved state: bring an older version up to SIM_VERSION, one step at a time.
//
// 6c (owner, 2026-12-14: "Don't worry about it, no one has played yet. Make that rule for a
// while"): the move to the 768 m land dropped the old steps. A save older than OLDEST is refused
// with a clear message and the game starts a new town. Old saves may
// break until version 1.0 (owner, 2026-12-24), so 15 moved OLDEST on from the 0.9 beta's 44, and no step
// has to be written before then (an easy one is kinder: 18's). From 1.0 on OLDEST stays, and every change to the state's shape adds a step
// here and a test.

import { SIM_VERSION } from './config.ts';
import { freshStory } from './story.ts';
import type { SimState } from './types.ts';

type Obj = Record<string, unknown>;
type Step = (s: Obj) => Obj;

/** The oldest save this game still loads (6c: the 768 m land; 6e: planted trees; 7c: turns, wall kinds, gates; 7e: hills and creeks change every seed's land; 7f: a town starts as a camp with one region; same rule; 8c: the warlords' strongholds clear the trees round them on every seed's land, so older saves are dropped; 9: a captured general, and the two who carry him; 9b: fields, food by kind, berry bushes; 9c: happiness, taxes, barley and ale; 9m: the dead and graveyards; 9d: ponds, deer, fish, meat; 9p: livestock, pastures, hay; 9n: what the general carries and has in hand; 9e: coal, copper and gold seams, steel, wares; 9f: flax, cloth, prices, orders and caravans; 9t: town events; 9g: upgrades; 9h: weather; 9j: the noble house and its crest); 9v: squad tactics; 9l: villagers called up to the towers, squads that defend the town; 15: the general starts with the bow, which nobody sells now, and the bushes start full). */
export const OLDEST = 45;

/** STEPS[v] turns a version-v state into version v + 1 (from OLDEST on: see the git history of this file for the older ones). */
const STEPS: Record<number, Step> = {
  45: (s) => ({ ...s, waiting: [] }), // 18: no site waits yet
  46: (s) => ({ ...s, logs: [], general: { ...(s.general as Obj), logs: 0, tree: -1, cuts: 0 } }), // 20: no logs yet
  47: (s) => ({ ...s, keepHit: -1 }), // 24: nobody has struck the main building
  48: (s) => s, // 30: only the general's command grew
  49: (s) => ({ ...s, raids: (s.raids as Obj[]).map((r) => ({ ...r, camp: null, alight: [] })), general: { ...(s.general as Obj), kindle: 0, burnt: false } }), // 31: no camp has slept yet
  50: (s) => ({ ...s, raids: (s.raids as Obj[]).map((r) => ({ ...r, twin: -1 })), coming: s.coming ? { ...(s.coming as Obj), second: null } : null }), // 32: every siege so far has one camp
  51: (s) => ({ ...s, buildings: (s.buildings as Obj[]).map((b) => ({ ...b, set: false })) }), // 25: every workplace is on automatic
  // 28: what stands on land lost earlier stops now, and its season starts now; no band has further to walk than it had.
  52: (s) => ({
    ...s, muster: null, coming: s.coming ? { ...(s.coming as Obj), early: 0 } : null,
    regions: (s.regions as Obj[]).map((r) => ({ ...r, lost: r.claimed ? -1 : s.tick })),
    ruins: (s.ruins as Obj[]).map((r) => ({ ...r, left: false })),
    raids: (s.raids as Obj[]).map((r) => ({ ...r, due: r.tick, near: true })),
  }),
  // 26: the messages kept so far have no place. 26 was 53 too on its own branch: a town kept there still needs 28's step.
  53: (s) => ('muster' in s ? s : STEPS[52]!(s)),
  54: (s) => ({ ...s, plunder: { captives: [], sacks: [], hoards: [] }, raids: (s.raids as Obj[]).map((r) => ({ ...r, haul: null })) }), // 29: nobody has carried anything off yet
  55: (s) => ({ ...s, warlords: (s.warlords as Obj[]).map((w) => ({ ...w, at: 'home', unit: -1, guards: [], led: 0, struck: -1, since: 0, dungeon: false, signs: 0, until: 0, angry: false })) }), // 33: each is by his fire a moment later
  56: (s) => ({ ...s, warlords: (s.warlords as Obj[]).map((w) => ({ ...w, blow: '', blows: 0, ax: 0, az: 0, open: -1 })) }), // 34: nobody is in a duel
  57: (s) => ({ ...s, story: { ...freshStory(), last: Math.max(-1, ...(s.raids as { id: number }[]).map((r) => r.id)) } }), // 35: its story starts now
};

/** Thrown for a save from before OLDEST: the caller starts a new town and says why. */
export class OldSaveError extends Error {}

/** Migrates a parsed save and returns it as the current state shape (the input may be changed too). */
export function migrate(raw: unknown, to = SIM_VERSION): SimState {
  let s = raw as Obj;
  let v = s?.version;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) throw new Error(`Not a Lanternfall save (version ${String(v)})`);
  if (v > SIM_VERSION) throw new Error(`This save is from a newer version (${v}) than the game (${SIM_VERSION}).`);
  if (v < 8) throw new OldSaveError(`This save is from before the big valley (version ${v}); a new town starts instead.`);
  if (v < OLDEST) throw new OldSaveError(`This save is from an older version of the game (${v}); a new town starts instead.`);
  while (v < to) {
    s = STEPS[v]!(s);
    v++;
    s.version = v;
  }
  return s as unknown as SimState;
}
