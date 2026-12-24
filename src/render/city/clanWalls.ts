// 7m: which clan builds in which walls (owner, 2026-12-21: "save all of them and tie them to
// different clans"). Six clans for 9j's six houses: every look serves two clans, no two clans share
// both. Render-only. A town keeps its clan for good (owner: "not switchable while playing"):
// `wearClan` runs once, before the town view is made. Until 9j has a picker that's the first clan (or
// ?clan= in the address); 9j saves the choice and gives the names, rulers and perks.

import { BRAZIER_LIFT, greatTowers, type Model, MODELS, type ModelName } from './buildings.ts';
import { gateColours, towerLifts, wallModels, type LogLook, type StoneLook } from './wallLooks.ts';

export interface ClanWalls {
  stone: StoneLook;
  log: LogLook;
}

/** Working ids, by what their walls say; 9j names the houses. */
export const CLANS = {
  /** Fieldstone and peeled logs: settlers who build with what they dig and fell. */
  frontier: { stone: 'B', log: 'A' },
  /** Dressed blocks, laid logs and stakes: soldiers. */
  bastion: { stone: 'A', log: 'C' },
  /** Limewash and brick, painted logs: rich, and showing it. */
  merchant: { stone: 'C', log: 'B' },
  /** Dressed blocks and painted shields: an old, proud court. */
  royal: { stone: 'A', log: 'B' },
  /** Fieldstone and laid logs: hill folk. */
  highland: { stone: 'B', log: 'C' },
  /** Limewash and peeled logs: river farmers. */
  river: { stone: 'C', log: 'A' },
} as const satisfies Record<string, ClanWalls>;
export type ClanId = keyof typeof CLANS;
export const CLAN_IDS = Object.keys(CLANS) as ClanId[];
export const DEFAULT_CLAN: ClanId = 'frontier';
export const isClan = (v: unknown): v is ClanId => typeof v === 'string' && Object.hasOwn(CLANS, v);

const GATES = ['gate', 'gateTimber', 'gateLeavesShut', 'gateLeavesOpen'] as const;
/** The gates in their own colours, as built. */
const plain = new Map<ModelName, Model>(GATES.map((k) => [k, MODELS[k]]));
/** Puts a clan's walls, towers and gates into MODELS, for views made after this. */
export function wearClan(id: ClanId): void {
  const { stone, log } = CLANS[id];
  Object.assign(MODELS, wallModels(stone, log));
  Object.assign(MODELS, greatTowers(MODELS)); // 9g
  for (const k of GATES) {
    const { parts, worn } = plain.get(k)!;
    MODELS[k] = { ...MODELS[k], parts: gateColours(parts, stone, log), ...(worn ? { worn: gateColours(worn, stone, log) } : {}) }; // 11: what breaks off, too
  }
  Object.assign(BRAZIER_LIFT, towerLifts(log));
}
wearClan(DEFAULT_CLAN);
