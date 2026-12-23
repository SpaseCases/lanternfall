// 9p: what the panel and the pasture ghost say of the herds. No DOM, so tests can read it.

import { HORSE, LIVESTOCK, PASTURE, type Animal, type Grazer } from '../sim/config.ts';
import { seasonOf } from '../sim/clock.ts';
import { fodderIn, herdings, type Herding, winterHay } from '../sim/livestock.ts';
import { pasturesOf, type PasturePlan } from '../sim/pastures.ts';
import { horseRoom } from '../sim/stable.ts';
import type { Building, Pasture, SimState } from '../sim/types.ts';

const MANY: Record<Animal, string> = { hen: 'hens', pig: 'pigs', sheep: 'sheep', cow: 'cows' };
const ONE: Record<Animal, string> = { hen: 'hen', pig: 'pig', sheep: 'sheep', cow: 'cow' };
export const head = (kind: Animal, n: number): string => `${n} ${n === 1 ? ONE[kind] : MANY[kind]}`;
export const PASTURE_NAME: Record<Grazer, string> = { sheep: 'Sheep pasture', cow: 'Cow pasture' };

/** The herd of a coop or pigpen, or of a pasture, once its building stands. */
export const herdingOf = (s: SimState, of: Building | Pasture): Herding | null => herdings(s).find((h) => (h.p ? h.p === of : h.b === of)) ?? null;

/** Over the bar: "8 of 12 hens". */
export const herdSays = (h: Herding): string => `${h.f.n} of ${head(h.f.kind, h.room)}`;

/** Hay in store and what the herds need for a winter. */
const haySays = (s: SimState): string => `Hay in store: ${s.hay}; the pastures' herds need ${winterHay(s)} for a winter.`;

/** What a coop, pigpen, byre or stable adds to its panel ('' for the rest). */
export function keeperSays(s: SimState, b: Building): string {
  if (b.work > 0) return '';
  if (b.kind === 'coop' || b.kind === 'pigpen') {
    const need = Math.ceil(b.flock!.n * LIVESTOCK[b.flock!.kind].feed);
    return `In winter they eat ${need} grain or vegetables a day. ${seasonOf(s.tick) === 'winter' && fodderIn(s, 'grain') < need ? 'There is not enough: they are starving.' : 'The keeper slaughters what is over its room.'}`;
  }
  if (b.kind === 'byre') return `Its keepers tend ${pasturesOf(s, b.id).reduce((a, p) => a + p.w * p.h, 0)} of ${PASTURE.most} tiles of pasture. ${haySays(s)}`;
  if (b.kind === 'stable') return s.horses < 2 ? 'Two horses or more will breed, with hay in store.' : s.horses >= horseRoom(s) ? 'No room for a foal.' : s.hay < HORSE.foalHay ? `The mares foal once there are ${HORSE.foalHay} hay in store.` : 'Now and then a foal is born, from spring to autumn.';
  return '';
}

/** A pasture's panel: its title, its state and its note. */
export function pastureSays(s: SimState, p: Pasture): [string, string, string] {
  const season = seasonOf(s.tick);
  const eats = season === 'winter' ? (s.hay > 0 ? 'Eating hay from the stores' : 'No hay left: the herd is starving') : season === 'spring' ? 'Grazing; the hay is growing' : `Grazing; ${Math.floor(p.hay)} hay to cut`;
  const gives = p.flock.kind === 'cow' ? 'Milk every day, and meat.' : 'Wool at the start of summer, and meat.';
  return [PASTURE_NAME[p.flock.kind as Grazer], `${p.w} × ${p.h} · ${eats}`, `${gives} ${haySays(s)}`];
}

export const pastureGhostSays = (p: PasturePlan, kind: Grazer): string => `${p.w} × ${p.h} pasture for ${head(kind, Math.max(2, Math.floor((p.w * p.h) / LIVESTOCK[kind].tiles)))}: ${p.wood} wood`;
