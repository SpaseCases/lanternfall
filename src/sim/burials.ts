// The dead (9m; owner, 2026-12-21: "add a morgue that you need build to bury bodies"). Whoever is killed on the town's
// land stays in `s.dead` till he is buried; the wild takes the rest. A morgue's worker goes out with a handcart, never
// near raiders, and brings them in, up to four a trip: the town's own to a grave each, raiders to the graveyard's pit.
// In winter the ground is frozen and they wait in the morgue. Bodies left lying near homes weigh on people (`unburied`,
// read by happiness.ts) from the second day; after a season they are gone.

import { seasonOf } from './clock.ts';
import { DAY_TICKS, GRID, GRIEF, MORGUE, TICK_HZ, TILE } from './config.ts';
import { isDawn } from './economy.ts';
import { nextAt, tileField } from './field.ts';
import { buildingCentre, findBuilding, tileCentre, tileIndex, tileOfMetres } from './grid.ts';
import { areaOf } from './grand.ts';
import { homesOf, moodSpeed, type Home } from './happiness.ts';
import { workTicksAt } from './repairs.ts';
import { emit } from './state.ts';
import { claimedAt } from './territory.ts';
import type { Building, Dead, Graveyard, SimState, Unit, UnitInput } from './types.ts';
import { IDLE, onFootprint, towards, walkTo } from './units.ts';
import { gravesLeft, graveSpot, graveTile, pitSpot } from './yards.ts';

export const lying = (d: Dead): boolean => d.cart < 0 && d.morgue < 0;
export const inside = (s: SimState, b: Building): Dead[] => s.dead.filter((d) => d.morgue === b.id);
export const onCart = (s: SimState, u: Unit): Dead[] => (s.dead.length ? s.dead.filter((d) => d.cart === u.id) : []);
const onOurLand = (s: SimState, x: number, z: number): boolean => !s.territory || claimedAt(s, tileOfMetres(x), tileOfMetres(z));

/** Someone has been killed (sim.ts): on the town's land he is one of the dead now. */
export function layDead(s: SimState, u: Unit): void {
  if (u.kind === 'ram' || u.kind === 'general' || !onOurLand(s, u.x, u.z)) return;
  const q = u.kind === 'soldier' ? s.squads.find((o) => o.id === u.squad) : undefined;
  s.dead.push({ id: u.id, kind: u.kind, role: q?.type ?? u.role, foe: u.kind === 'raider' || q?.side === 1, x: u.x, z: u.z, at: s.tick, cart: -1, morgue: -1 });
  if (s.dead.length > MORGUE.most) s.dead.splice(Math.max(0, s.dead.findIndex(lying)), 1);
}

/** Once a tick: the dead on a cart go with it, and are set down if its man is gone or a morgue falls. At dawn the wild takes the oldest. */
export function stepDead(s: SimState): void {
  if (!s.dead.length) return;
  for (const d of s.dead) {
    if (d.morgue >= 0) {
      if (!findBuilding(s, d.morgue)) d.morgue = -1;
    } else if (d.cart >= 0) {
      const u = s.units.find((o) => o.id === d.cart);
      if (u) (d.x = u.x), (d.z = u.z);
      if (!u || u.hp <= 0 || findBuilding(s, u.job)?.kind !== 'morgue') d.cart = -1;
    }
  }
  if (!isDawn(s.tick)) return;
  s.dead = s.dead.filter((d) => !lying(d) || (s.tick - d.at < MORGUE.lies && onOurLand(s, d.x, d.z)));
  // Said once for each fight: on the morning they begin to weigh on people.
  const n = s.dead.filter((d) => lying(d) && s.tick - d.at >= DAY_TICKS && s.tick - d.at < 2 * DAY_TICKS).length;
  if (n) emit(s, 'unburied', `${n === 1 ? 'A body lies' : `${n} bodies lie`} unburied. ${s.buildings.some((b) => b.kind === 'morgue') ? '' : 'A morgue would see to the dead.'}`.trim(), s.dead.find((d) => lying(d)));
}

/** How much the unburied weigh on the town, 0 to 1: each lying near a home, from its second day, fading in its last. */
export function unburied(s: SimState, homes: readonly Home[] = homesOf(s)): number {
  let sum = 0;
  for (const d of s.dead) {
    const age = s.tick - d.at;
    if (!lying(d) || age < DAY_TICKS || !nearHome(d, homes)) continue;
    sum += GRIEF.each * Math.max(0, Math.min(1, (MORGUE.lies - age) / DAY_TICKS));
  }
  return Math.min(1, sum);
}
const nearHome = (d: Dead, homes: readonly Home[]): boolean =>
  homes.some((h) => {
    const c = buildingCentre(h.b);
    return (c.x - d.x) ** 2 + (c.z - d.z) ** 2 <= (GRIEF.near * TILE) ** 2;
  });

/** What a burial in reach of a church still lifts happiness by. */
export const blessed = (s: SimState): number => (s.mood.funeral >= 0 && s.tick - s.mood.funeral < GRIEF.days * DAY_TICKS ? GRIEF.lift : 0);

const frozen = (s: SimState): boolean => seasonOf(s.tick) === 'winter';
const tileAt = (x: number, z: number): number => tileIndex(tileOfMetres(x), tileOfMetres(z));

/** Can u walk to tile t? */
function canWalk(s: SimState, u: Unit, t: number): boolean {
  const here = tileAt(u.x, u.z);
  return here === t || nextAt(tileField(s, t, here), here) >= 0;
}
function stepTo(s: SimState, u: Unit, t: number, x: number, z: number): UnitInput {
  const here = tileAt(u.x, u.z);
  if (here === t) return towards(u, x, z);
  const n = nextAt(tileField(s, t, here), here);
  if (n < 0) return IDLE;
  const nx = n % GRID;
  return towards(u, tileCentre(nx) + u.ox * 0.6, tileCentre((n - nx) / GRID) + u.oz * 0.6);
}

/** Near enough to a morgue to be its business. */
export function inReach(b: Building, x: number, z: number): boolean {
  const c = buildingCentre(b);
  return (c.x - x) ** 2 + (c.z - z) ** 2 <= (MORGUE.reach * TILE) ** 2;
}
const foesNear = (s: SimState, x: number, z: number): boolean =>
  s.units.some((o) => (o.kind === 'raider' || o.kind === 'ram') && o.hp > 0 && (o.x - x) ** 2 + (o.z - z) ** 2 < MORGUE.foes ** 2);

/** The body he goes for next: the nearest he can get to, nobody else after it, within `most` metres of him. */
function pickDead(s: SimState, u: Unit, b: Building, most = Infinity): Dead | null {
  const taken = new Set(s.units.filter((o) => o !== u && (o.task === 'toDead' || o.task === 'lift')).map((o) => o.dest));
  const far = (d: Dead): number => (d.x - u.x) ** 2 + (d.z - u.z) ** 2;
  const list = s.dead.filter((d) => lying(d) && !taken.has(d.id) && far(d) <= most * most && inReach(b, d.x, d.z)).sort((p, q) => far(p) - far(q) || p.id - q.id);
  return list.find((d) => !foesNear(s, d.x, d.z) && canWalk(s, u, tileAt(d.x, d.z))) ?? null;
}

/** Where a body goes: the nearest graveyard in reach with room for it (the pit always has). */
function yardFor(s: SimState, u: Unit, b: Building, foe: boolean): Graveyard | null {
  const far = (g: Graveyard): number => (pitSpot(g).x - u.x) ** 2 + (pitSpot(g).z - u.z) ** 2;
  return s.yards.filter((g) => (foe || gravesLeft(g) > 0) && inReach(b, pitSpot(g).x, pitSpot(g).z)).sort((p, q) => far(p) - far(q) || p.id - q.id)
    .find((g) => canWalk(s, u, foe ? tileAt(pitSpot(g).x - 0.1, pitSpot(g).z) : graveTile(g, g.graves))) ?? null;
}

/** The next of these to go into the ground, and where: the town's own first. Null in winter, or with no room. */
function nextGrave(s: SimState, u: Unit, b: Building, them: readonly Dead[]): { d: Dead; g: Graveyard } | null {
  if (frozen(s)) return null;
  for (const foe of [false, true]) {
    const d = them.find((o) => o.foe === foe);
    const g = d ? yardFor(s, u, b, foe) : null;
    if (d && g) return { d, g };
  }
  return null;
}

/** What a morgue's worker does next (economy.ts `planJob`): sets his task, or says why there is nothing. */
export function planBurial(s: SimState, u: Unit, b: Building): string | null {
  const cart = onCart(s, u);
  const held = inside(s, b);
  const space = MORGUE.holds - held.length - cart.length;
  const grave = nextGrave(s, u, b, cart.length ? cart : held);
  // Another to fetch: near by if there is someone on the cart already.
  const next = cart.length < MORGUE.cart && (space > 0 || grave) ? pickDead(s, u, b, cart.length ? MORGUE.gather : Infinity) : null;
  if (next) return (u.task = 'toDead'), (u.dest = next.id), null;
  if (cart.length) {
    // Straight to the graveyard, unless others are still lying out there and there's room to leave these inside.
    if (grave && !(space >= 0 && pickDead(s, u, b))) return toGrave(u, grave), null;
    if (space >= 0) return (u.task = 'bier'), (u.dest = b.id), null;
  } else if (grave) return (u.task = 'bier'), (u.dest = b.id), null; // for the ones inside
  if (!held.length) return s.dead.some((d) => lying(d) && inReach(b, d.x, d.z)) ? 'No safe way to the dead that still lie out there.' : '';
  const full = space <= 0 ? 'The morgue is full. ' : '';
  return full + (frozen(s) ? 'The ground is frozen: the dead wait here until spring.' : 'There is no room for the dead: drag out a graveyard near here.');
}

function toGrave(u: Unit, { d, g }: { d: Dead; g: Graveyard }): void {
  u.task = 'toGrave';
  u.dest = g.id;
  u.plant = d.foe ? tileAt(pitSpot(g).x - 0.1, pitSpot(g).z) : graveTile(g, g.graves);
}

function idle(u: Unit): UnitInput {
  u.task = 'idle';
  u.timer = 0;
  u.dest = -1;
  u.plant = -1;
  u.prey = -1;
  return IDLE;
}

/** A morgue's worker at one of his tasks (economy.ts `villagerBrain`). */
export function undertaker(s: SimState, u: Unit): UnitInput {
  const b = findBuilding(s, u.job);
  if (b?.kind !== 'morgue') return idle(u);
  switch (u.task) {
    case 'toDead':
    case 'lift': {
      const d = s.dead.find((o) => o.id === u.dest);
      if (!d || !lying(d)) return idle(u);
      const t = tileAt(d.x, d.z);
      if (u.task === 'lift') {
        if (--u.timer > 0) return IDLE;
        d.cart = u.id;
        return idle(u);
      }
      if ((s.tick + u.id) % TICK_HZ === 0 && foesNear(s, d.x, d.z)) return idle(u);
      // One who fell on a wall or a tower is let down to its foot.
      if ((d.x - u.x) ** 2 + (d.z - u.z) ** 2 < (s.grid[t] ? 3.2 : 1.3) ** 2) {
        u.task = 'lift';
        u.timer = workTicksAt(b, MORGUE.lift, moodSpeed(s));
        return IDLE;
      }
      const way = stepTo(s, u, t, d.x, d.z);
      return way === IDLE ? idle(u) : way;
    }
    case 'bier': {
      if (!onFootprint(u, b)) {
        const way = walkTo(s, u, b);
        return way === IDLE ? idle(u) : way;
      }
      const cart = onCart(s, u);
      const c = buildingCentre(b);
      for (const d of cart) (d.cart = -1), (d.morgue = b.id), (d.x = c.x), (d.z = c.z);
      // Nobody on the cart: he's here for some of those inside.
      if (!cart.length) {
        const own = nextGrave(s, u, b, inside(s, b));
        if (own) for (const d of inside(s, b).filter((o) => o.foe === own.d.foe).slice(0, MORGUE.cart)) (d.morgue = -1), (d.cart = u.id);
      }
      return idle(u);
    }
    case 'toGrave':
    case 'dig': {
      const g = s.yards.find((o) => o.id === u.dest);
      const cart = onCart(s, u);
      if (!g || !cart.length) return idle(u);
      const own = gravesLeft(g) > 0 ? cart.find((d) => !d.foe) : undefined;
      const foes = own ? [] : cart.filter((d) => d.foe);
      if (!own && !foes.length) return idle(u);
      if (u.task === 'dig') {
        if (--u.timer > 0) return IDLE;
        bury(s, g, own ? [own] : foes);
        return idle(u);
      }
      const at = own ? graveSpot(g, g.graves) : pitSpot(g);
      const t = own ? graveTile(g, g.graves) : tileAt(at.x - 0.1, at.z);
      if ((at.x - u.x) ** 2 + (at.z - u.z) ** 2 < 1.2 ** 2) {
        u.task = 'dig';
        u.plant = t;
        u.timer = workTicksAt(b, own ? MORGUE.dig : MORGUE.pit * foes.length, moodSpeed(s));
        return IDLE;
      }
      const way = stepTo(s, u, t, at.x, at.z);
      return way === IDLE ? idle(u) : way;
    }
  }
  return idle(u);
}

/** Into the ground: a grave for one of the town's, the pit for raiders. */
function bury(s: SimState, g: Graveyard, them: readonly Dead[]): void {
  s.dead = s.dead.filter((d) => !them.includes(d));
  if (them[0]!.foe) (g.pit += them.length), (s.stats.pitted += them.length);
  else {
    if (them[0]!.kind !== 'villager') g.arms.push(g.graves);
    g.graves++;
    s.stats.buried++;
    const c = pitSpot(g);
    const church = s.buildings.some((o) => {
      if (o.kind !== 'church' || o.work > 0 || o.fire > 0 || !o.workers.length) return false;
      const p = buildingCentre(o);
      return (p.x - c.x) ** 2 + (p.z - c.z) ** 2 <= (areaOf({ kind: 'church', grade: o.grade }) * TILE) ** 2;
    });
    if (church) s.mood.funeral = s.tick;
  }
  if (!s.dead.length) emit(s, 'buried', 'The dead are buried.');
}
