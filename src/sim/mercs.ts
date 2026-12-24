// 9l: mercenary companies (owner, 2026-12-23: "Make the hiring for gold be mercenaries that have their own crest and
// cost gold to hire and upkeep"). One of each kind of soldier, each with its own name and crest, hired whole for gold
// at the hall. A company is a squad like the others (orders, tactics, breaking) but nobody's villagers: they feed
// themselves, march in by the road the caravans take, want their pay every dawn, and leave the morning it isn't there. Prices in MERCS (config.ts).

import { BUILDINGS, GRID, MERC_MARCH, MERC_REST, MERCS, SOLDIER, SQUAD_TYPES, TILE, type SquadType } from './config.ts';
import { newSquad, orderSquad, slotPos } from './army.ts';
import { keepOf } from './grid.ts';
import type { Crest } from './noble.ts';
import { seatLevel } from './seat.ts';
import { addSoldier, emit } from './state.ts';
import { caravanRoad } from './trade.ts';
import type { SimState, Squad } from './types.ts';

/** Who they are. No house starts from any of these crests. */
export const COMPANIES: Record<SquadType, { name: string; crest: Crest }> = {
  pike: { name: 'The Long Thorns', crest: { pattern: 'stripes', symbol: 'tower', cut: 'pointed', field: 'gold', charge: 'black' } },
  archer: { name: 'The Lantern Bows', crest: { pattern: 'halves', symbol: 'lantern', cut: 'tongues', field: 'black', charge: 'orange' } },
  knight: { name: 'The Iron Oath', crest: { pattern: 'cross', symbol: 'sword', cut: 'square', field: 'grey', charge: 'red' } },
  cavalry: { name: 'The Red Spurs', crest: { pattern: 'chevron', symbol: 'paw', cut: 'swallowtail', field: 'red', charge: 'cream' } },
};

export const companyOf = (s: SimState, type: SquadType): Squad | undefined => s.squads.find((q) => q.hired && q.type === type);
export const menIn = (s: SimState, q: Squad): number => s.units.reduce((n, u) => n + (u.squad === q.id && u.kind === 'soldier' && u.hp > 0 ? 1 : 0), 0);
/** What a company wants each dawn. */
export const payOf = (s: SimState, q: Squad): number => menIn(s, q) * MERCS[q.type].keep;

/** Why a company can't be hired now, or null. */
export function hireProblem(s: SimState, type: SquadType): string | null {
  if (seatLevel(s) < 1) return 'Mercenaries only come to a hall: raise the camp first.';
  if (companyOf(s, type)) return 'They already serve you.';
  if (s.tick < s.mercs[type]) return 'They are gathering new men: ask again in a few days.';
  return s.gold < MERCS[type].hire ? `They want ${MERCS[type].hire} gold (you have ${Math.floor(s.gold)}).` : null;
}

/** The 'hire' command: the company comes marching up the road to the main building (at its door at once if no road leads in). */
export function hire(s: SimState, type: SquadType): Squad | null {
  if (!MERCS[type]) return null;
  const why = hireProblem(s, type);
  if (why !== null) {
    emit(s, 'denied', why);
    return null;
  }
  const keep = keepOf(s)!;
  const { men, hire: price, keep: pay } = MERCS[type];
  // Each company has a place of its own at the door, and its own stretch of the road, so that two hired at once don't walk in each other.
  const place = SQUAD_TYPES.indexOf(type);
  const [hx, hz] = [(keep.x + 1.5) * TILE + (place - 1.5) * 7, (keep.y + BUILDINGS.keep.size) * TILE + 4];
  const road = caravanRoad(s, keep);
  const from = road ? road[Math.max(0, road.length - 1 - MERC_MARCH - place * 4)]! : -1;
  const q = newSquad(s, type, from < 0 ? hx : ((from % GRID) + 0.5) * TILE, from < 0 ? hz : (Math.floor(from / GRID) + 0.5) * TILE, men, -1);
  q.hired = true;
  q.name = COMPANIES[type].name;
  q.want = men;
  s.gold -= price;
  for (let k = 0; k < men; k++) addSoldier(s, ...slotPos(q, men, k, 0, 0), SOLDIER[type].hp, q.id).slot = k;
  if (from >= 0) orderSquad(s, { t: 'order', squad: q.id, order: 'move', x: hx, z: hz });
  emit(s, 'recruited', `${q.name} take your ${price} gold and are marching in: ${men} men, ${men * pay} gold every morning.`);
  return q;
}

/** A company leaves, or is no more. */
export function companyGone(s: SimState, q: Squad, says: string): void {
  s.units = s.units.filter((u) => u.squad !== q.id);
  s.squads = s.squads.filter((o) => o !== q);
  s.mercs[q.type] = s.tick + MERC_REST;
  emit(s, 'deserted', says);
}

/** Every dawn, after the taxes: each company is paid, or goes. */
export function payCompanies(s: SimState): void {
  for (const type of SQUAD_TYPES) {
    const q = companyOf(s, type);
    if (!q) continue;
    const pay = payOf(s, q);
    if (s.gold < pay) {
      companyGone(s, q, `${q.name} wanted ${pay} gold this morning and didn't get it: they have left.`);
      continue;
    }
    s.gold -= pay;
    if (s.gold < pay) emit(s, 'idle', `${q.name} want ${pay} gold again tomorrow morning, and you have ${Math.floor(s.gold)}.`);
  }
}
