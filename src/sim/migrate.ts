// Loading a saved state: bring an older version up to SIM_VERSION, one step at a time.
//
// 6c (owner, 2026-12-14: "Don't worry about it, no one has played yet. Make that rule for a
// while"): the move to the 768 m land dropped the old steps. A save older than OLDEST is refused
// with a clear message and the game starts a new town. Once people play, every change to the
// state's shape adds a step here and a test again.

import { SIM_VERSION, raidPlan } from './config.ts';
import { tickAt } from './clock.ts';
import type { SimState } from './types.ts';

type Obj = Record<string, unknown>;
type Step = (s: Obj) => Obj;

/** The oldest save this game still loads (6c: the 768 m land; 6e: planted trees; 7c: turns, wall kinds, gates; 7e: hills and creeks change every seed's land; 7f: a town starts as a camp with one region; same rule). */
export const OLDEST = 12;

/** STEPS[v] turns a version-v state into version v + 1. */
const STEPS: Record<number, Step> = {
  /** 7i: wall torches and braziers, and the lights' paid-for flag. */
  12: (s) => {
    for (const b of s.buildings as Obj[]) b.torch = b.brazier = false;
    s.lightRev = 0;
    s.lightsOut = false;
    return s;
  },
  /** 7d: squads' line width, march group and placed flag. */
  13: (s) => {
    for (const q of s.squads as Obj[]) {
      q.cols = 0;
      q.group = 0;
      q.placed = false;
    }
    return s;
  },
  /** 7j: everyone starts on the ground. */
  14: (s) => {
    for (const u of s.units as Obj[]) {
      u.up = false;
      u.climb = 0;
      u.climbTo = -1;
    }
    return s;
  },
  /** Cobblestone roads: every road so far is gravel. */
  15: (s) => {
    s.cobbles = [];
    return s;
  },
  /** 7m: stair towers. Nobody is in one; men already on a wall with no tower let themselves down when they're sent off it. */
  16: (s) => {
    s.walkRev = 0;
    for (const u of s.units as Obj[]) {
      u.tw = -1;
      u.h = 0;
    }
    return s;
  },
  /** 7n: engines on towers: none yet. */
  17: (s) => {
    for (const b of s.buildings as Obj[]) b.engine = null;
    s.shots = [];
    s.bursts = [];
    return s;
  },
  /** 7p: wear and repair: nothing marked, no rubble, nothing owed. */
  18: (s) => {
    for (const b of s.buildings as Obj[]) b.first = false;
    s.ruins = [];
    s.owed = { wood: 0, stone: 0 };
    Object.assign(s.stats as Obj, { repairWood: 0, repairStone: 0, rebuilt: 0 });
    return s;
  },
  /** 7r: fire: nothing burns. */
  19: (s) => {
    for (const b of s.buildings as Obj[]) {
      b.fire = 0;
      if (b.engine) (b.engine as Obj).lit = false;
    }
    for (const r of s.ruins as Obj[]) r.burnt = false;
    for (const b of s.shots as Obj[]) b.lit = false;
    s.wild = [];
    s.ash = [];
    s.lines = [];
    s.pools = [];
    s.fireRev = 0;
    Object.assign(s.stats as Obj, { burnt: 0, treesBurnt: 0 });
    return s;
  },
  /** 7h: four troop types, horses and scouts. */
  20: (s) => {
    const names: Record<string, [string, string, string]> = { spear: ['pike', 'Spears', 'Pikemen'], sword: ['knight', 'Swords', 'Knights'] };
    for (const q of s.squads as Obj[]) {
      const n = names[q.type as string];
      if (n) (q.type = n[0]), (q.name = (q.name as string).replace(n[1], n[2]));
      q.side = 0;
      q.barded = false;
    }
    s.horses = 0;
    s.scouting = [];
    return s;
  },
  /** 8: raiders' roles, bands' tactics, the horn and the difficulty. */
  21: (s) => {
    for (const u of s.units as Obj[]) u.role = u.kind === 'raider' ? 'axe' : '';
    for (const r of s.raids as Obj[]) Object.assign(r, { tactics: false, phase: 'march', gx: -1, gz: -1, since: r.tick, men: r.size, melee: r.size, goals: [-1], pillage: -1, broke: false, fled: 0, seen: true });
    s.coming = null;
    s.level = 'normal';
    return s;
  },
  /** 8a: the winter siege. The raids' numbering changed: the next one is found again from the date. */
  22: (s) => {
    for (const u of s.units as Obj[]) u.engine = u.kind === 'ram' ? 'ram' : '';
    for (const r of s.raids as Obj[]) Object.assign(r, { siege: 0, great: false, until: 0, engines: [], ladders: 0, climbs: [] });
    for (const b of s.shots as Obj[]) b.foe = '';
    for (const p of s.pools as Obj[]) p.foe = false;
    s.ladders = [];
    s.coming = null;
    if ((s.nextRaid as number) < 1e5) {
      let i = 0;
      for (let p = raidPlan(0); tickAt(p.day, p.hour) <= (s.tick as number); p = raidPlan(i)) i++;
      s.nextRaid = i;
    }
    return s;
  },
  /** 8b: the general buys his gear; what he had he keeps. */
  23: (s) => {
    Object.assign(s.general as Obj, { owned: ['sword', 'axe', 'bow'], torch: false, load: 0, horse: null, mounted: false, couch: 0 });
    for (const b of s.bolts as Obj[]) b.heavy = false;
    return s;
  },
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
