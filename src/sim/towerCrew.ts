// 9l (owner, 2026-12-23: "Should I make it so the archer towers need to be manned?", "Have manner towers be the
// main option"): an archer tower shoots only with people up in it. When raiders come, villagers near a tower leave
// what they're at and climb it, up to half the town, those nearest the raiders first; when it's over they go back
// to their jobs. They shoot slowly. Archers sent onto a tower (the Walls order) keep it shooting as fast and further, beside their own bows,
// and the villagers leave it to them. Numbers in TOWER_CREW (config.ts). Pure: no DOM, no clock, no trig.

import { GRID, TILE, TOWER_CREW } from './config.ts';
import { isFoe, TOWER_POSTS } from './army.ts';
import { buildingCentre, tileIndex, tileOfMetres } from './grid.ts';
import { nextAt, tileField } from './field.ts';
import type { Building, SimState, Unit, UnitInput } from './types.ts';
import { towards } from './units.ts';
import { goUp, nodeOf, offGround, onTop, reachable, standAt, walkTop, wayUp } from './walks.ts';

/** Who is up in each archer tower and can shoot, by its tile. */
export interface Hands { villagers: number; archers: number }

const tileOfTower = (b: Building): number => tileIndex(b.x, b.y);

export function towerHands(s: SimState): Map<number, Hands> {
  const out = new Map<number, Hands>();
  const archers = new Set(s.squads.filter((q) => q.type === 'archer' && !q.side && q.state !== 'broken').map((q) => q.id));
  for (const u of s.units) {
    const archer = u.kind === 'soldier' && archers.has(u.squad);
    if (u.hp <= 0 || !(archer || (u.kind === 'villager' && u.post >= 0)) || !onTop(u)) continue;
    const t = nodeOf(s, u);
    if (t < 0) continue;
    let h = out.get(t);
    if (!h) out.set(t, (h = { villagers: 0, archers: 0 }));
    if (archer) h.archers++;
    else h.villagers++;
  }
  return out;
}

export const handsIn = (s: SimState, b: Building): Hands => towerHands(s).get(tileOfTower(b)) ?? { villagers: 0, archers: 0 };

/** How fast it shoots with these people in it: 0 with nobody, 1 at best. */
export const towerPace = (h: Hands | undefined): number => (h ? Math.min(1, h.archers * TOWER_CREW.archer + h.villagers * TOWER_CREW.villager) : 0);

/** Towers' tiles that archers of a squad have posts on (only the posts there are men for). */
function heldByArchers(s: SimState): Set<number> {
  const out = new Set<number>();
  for (const q of s.squads) {
    if (q.type !== 'archer' || q.side || q.order !== 'walls' || q.state === 'broken') continue;
    const n = Math.min(q.posts.length / 2, s.units.reduce((k, u) => k + (u.squad === q.id && u.hp > 0 ? 1 : 0), 0));
    for (let i = 0; i < n; i++) out.add(tileIndex(tileOfMetres(q.posts[i * 2]!), tileOfMetres(q.posts[i * 2 + 1]!)));
  }
  return out;
}

/** Once a tick: while raiders are about, who goes up which tower; when they're gone, everyone back to work. */
export function callUp(s: SimState, raidOn: boolean): void {
  if (!raidOn) {
    for (const u of s.units) if (u.post >= 0) u.post = -1;
    return;
  }
  if (s.tick % TOWER_CREW.every !== 0) return;
  const towers = s.buildings.filter((b) => b.kind === 'tower' && b.work <= 0 && b.fire <= 0);
  const held = heldByArchers(s);
  const open = new Map(towers.filter((b) => !held.has(tileOfTower(b))).map((b) => [b.id, 0]));
  let folk = 0;
  let up = 0;
  for (const u of s.units) {
    if (u.kind !== 'villager' || u.hp <= 0) continue;
    folk++;
    if (u.post < 0) continue;
    const n = open.get(u.post);
    // The tower fell, burns, or archers have it now.
    if (n === undefined) u.post = -1;
    else open.set(u.post, n + 1), up++;
  }
  let left = Math.floor(folk * TOWER_CREW.share) - up;
  if (left <= 0 || !open.size) return;
  const foes = s.units.filter((u) => isFoe(u) && u.camp < 0);
  const short = towers.filter((b) => (open.get(b.id) ?? TOWER_CREW.men) < TOWER_CREW.men).map((b) => {
    const c = buildingCentre(b);
    let d = Infinity;
    for (const e of foes) d = Math.min(d, (e.x - c.x) ** 2 + (e.z - c.z) ** 2);
    return { b, c, d };
  }).sort((a, b) => a.d - b.d || a.b.id - b.b.id);
  const engines = new Set(s.buildings.filter((b) => b.engine).map((b) => b.id));
  const free = s.units.filter((u) => u.kind === 'villager' && u.hp > 0 && u.post < 0 && u.task !== 'bucket' && !offGround(u) && !engines.has(u.job));
  for (const { b, c } of short) {
    if (!reachable(s, tileOfTower(b))) continue;
    for (let n = open.get(b.id)!; n < TOWER_CREW.men && left > 0 && free.length; n++) {
      let k = -1;
      let bd = TOWER_CREW.far ** 2;
      free.forEach((u, i) => {
        const d = (u.x - c.x) ** 2 + (u.z - c.z) ** 2;
        if (d < bd) (bd = d), (k = i);
      });
      if (k < 0) break;
      free.splice(k, 1)[0]!.post = b.id;
      left--;
    }
  }
}

/** Up to a place on tile `node` and at (x, z) on it, or null when there's no way up. The engines' crews go this way too. */
export function manPlace(s: SimState, u: Unit, node: number, x: number, z: number): UnitInput | null {
  const way = offGround(u) ? null : wayUp(s, node, u.x, u.z);
  if (!offGround(u) && !way) return null;
  if (u.task !== 'crew') {
    u.task = 'crew';
    u.node = u.plant = u.dest = -1;
    u.timer = 0;
  }
  if (!way) return walkTop(s, u, node, x, z);
  const [fx, fz] = [((way.foot % GRID) + 0.5) * TILE, (Math.floor(way.foot / GRID) + 0.5) * TILE];
  const here = tileIndex(tileOfMetres(u.x), tileOfMetres(u.z));
  if ((u.x - fx) ** 2 + (u.z - fz) ** 2 < 0.8 * 0.8) return goUp(s, u, way.high);
  const next = here === way.foot ? -1 : nextAt(tileField(s, way.foot, here), here);
  if (next < 0) return towards(u, fx, fz);
  return towards(u, ((next % GRID) + 0.5 + u.ox * 0.3) * TILE, (Math.floor(next / GRID) + 0.5 + u.oz * 0.3) * TILE);
}

/** Where on the tower's floor this villager stands: the second and third of the archers' places. */
export function postSpot(s: SimState, u: Unit, b: Building): [number, number] {
  let i = 1;
  for (const o of s.units) if (o.post === b.id && o.id < u.id) i++;
  const [mx, mz] = standAt(s, tileOfTower(b));
  const [ox, oz] = TOWER_POSTS[i % TOWER_POSTS.length]!;
  return [mx + ox, mz + oz];
}

/** A villager called up to a tower: up to it and at his place. Null: he has none, or there's no way up. */
export function postBrain(s: SimState, u: Unit): UnitInput | null {
  if (u.post < 0) return null;
  const b = s.buildings.find((o) => o.id === u.post);
  const go = b ? manPlace(s, u, tileOfTower(b), ...postSpot(s, u, b)) : null;
  if (!go) u.post = -1;
  return go;
}
