// Damage to buildings, archer towers and their arrows.

import { DT, KEEP_ALARM, SHOT, TOWER, TOWER_CREW } from './config.ts';
import { isNight } from './clock.ts';
import { canSee } from './lights.ts';
import { buildingCentre, tileIndex } from './grid.ts';
import { setAlight } from './fire.ts';
import { shotAtGeneral } from './general.ts';
import { retarget, shotSpeed } from './raiderTactics.ts';
import { addRuin } from './repairs.ts';
import { seatNow } from './seat.ts';
import { towerRange } from './upgrades.ts';
import { chance } from './rng.ts';
import { emit, removeBuilding } from './state.ts';
import { flyVolley, shotShare } from './tactics.ts';
import { towerHands, towerPace } from './towerCrew.ts';
import type { Building, SimState, Unit } from './types.ts';
import { heightOf } from './walks.ts';
import { inPlainSight, rangeIn } from './weather.ts';
import { tollBuilding } from './story.ts';

export const NAMES: Record<Building['kind'], string> = {
  keep: 'The keep', house: 'A house', woodcutter: 'A woodcutter', forester: 'A forester', builder: "A builder's hut", quarry: 'A quarry',
  wall: 'A wall segment', gate: 'A gate', tower: 'An archer tower', stairtower: 'A stair tower', enginetower: 'An engine tower',
  farm: 'A farmhouse', windmill: 'A windmill', bakery: 'A bakery', granary: 'A granary', coop: 'A chicken coop', pigpen: 'A pigpen', byre: 'A byre', well: 'A well', church: 'The church', brewery: 'A brewery', tavern: 'A tavern', morgue: 'The morgue', forge: 'A forge', coppersmith: 'A coppersmith', mint: 'The mint', weaver: "A weaver's", market: 'The market square', tradepost: 'The trading post', gatherer: "A gatherer's hut", hunter: 'A hunting hut', fisher: 'A fishing hut', smokehouse: 'A smokehouse', storehouse: 'A storehouse', mine: 'A mine', smelter: 'A smelter', smithy: 'A smithy', outpost: 'An outpost', barracks: 'A barracks', stable: 'A stable', scoutpost: 'A scout post', lamp: 'A lamp post',
};

/** What a message calls a building: the main building by its level. */
export const nameOf = (s: SimState, b: Building): string => (b.kind === 'keep' ? `The ${seatNow(s)}` : NAMES[b.kind]);

/** An enemy's blow. */
export function damageBuilding(s: SimState, b: Building, dmg: number): void {
  if (b.hp <= 0) return;
  // 24: the first blow on the main building in a while sounds the alarm.
  if (b.kind === 'keep') {
    if (s.keepHit < 0 || s.tick - s.keepHit > KEEP_ALARM.quiet) emit(s, 'keepHit', `They are at the ${seatNow(s)}!`, b);
    s.keepHit = s.tick;
  }
  b.hp -= dmg;
  if (b.hp > 0) return;
  b.hp = 0;
  s.stats.buildingsLost++;
  tollBuilding(s, b, false);
  if (b.kind === 'keep') {
    s.outcome = 'lost';
    emit(s, 'keepFallen', `${nameOf(s, b)} has fallen.`, b);
    return;
  }
  removeBuilding(s, b);
  retarget(s, b);
  addRuin(s, b); // 7p: a wall, gate or tower leaves rubble for the builders
  emit(s, 'destroyed', `${NAMES[b.kind]} was destroyed.`, b);
}

/**
 * Towers pick the nearest attacker (raider or ram; never the general or a soldier) in range (ties
 * go to the lower id) and loose an arrow. 7i: at night only one they can see (`canSee`: close by,
 * on lit ground or carrying a torch). 9l: only with people up in it, and as fast as they can (towerCrew.ts).
 */
export function stepTowers(s: SimState): void {
  const night = isNight(s.tick);
  const weather = rangeIn(s); // 9h: a storm
  const hands = towerHands(s); // 9l
  for (const b of s.buildings) {
    if (b.kind !== 'tower' || b.work > 0) continue; // M5: a tower site shoots once it's built
    if (b.cooldown > 0) {
      b.cooldown--;
      continue;
    }
    const h = hands.get(tileIndex(b.x, b.y));
    const pace = towerPace(h);
    if (pace <= 0) continue;
    const range = towerRange(b) * (h!.archers ? TOWER_CREW.range : 1);
    const c = buildingCentre(b);
    let best: Unit | null = null;
    let bestD = range ** 2;
    const short = bestD * weather * weather;
    for (const u of s.units) {
      if ((u.kind !== 'raider' && u.kind !== 'ram') || u.hp <= 0) continue;
      const dx = u.x - c.x;
      const dz = u.z - c.z;
      const d = dx * dx + dz * dz;
      if (d > short && !inPlainSight(u)) continue;
      if ((d < bestD || (d === bestD && best && u.id < best.id)) && (!night || canSee(s, c.x, c.z, u, true))) {
        bestD = d;
        best = u;
      }
    }
    if (!best) continue;
    s.arrows.push({ id: s.nextId++, x: c.x, y: TOWER.height, z: c.z, target: best.id, ttl: Math.ceil((range * 2) / TOWER.arrowSpeed / DT), dmg: TOWER.damage });
    b.cooldown = Math.round(TOWER.reloadTicks / pace);
  }
}

/** Arrows home in on their target and hit when they reach it. */
export function stepArrows(s: SimState): void {
  const keep: typeof s.arrows = [];
  for (const a of s.arrows) {
    // 9v: a volley's arrow comes down in its ring, whoever stands there.
    if (a.by === 'volley') {
      if (!flyVolley(s, a)) keep.push(a);
      continue;
    }
    // 8: a fire arrow or a torch flies to a building, everything else to its man.
    const t = a.target >= 0 ? s.units.find((u) => u.id === a.target && u.hp > 0) : null;
    if ((!t && a.tx === undefined) || --a.ttl <= 0) continue;
    const step = shotSpeed(a.by) * DT;
    const dx = (t ? t.x : a.tx!) - a.x;
    const dy = (t && a.by ? 1.2 + heightOf(s, t) : t ? 1.2 : 2.5) - a.y;
    const dz = (t ? t.z : a.tz!) - a.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d <= step) {
      if (!t) {
        if (a.by === 'torch' || chance(s, SHOT.fireCatch)) setAlight(s, a.tx!, a.tz!, a.by === 'torch' ? SHOT.torchHeat : SHOT.fireHeat);
      } else if (t.kind === 'general') shotAtGeneral(s, t, a.dmg, dx, dz);
      else t.hp -= a.dmg * shotShare(s, t, dx, dz);
      continue;
    }
    a.x += (dx / d) * step;
    a.y += (dy / d) * step;
    a.z += (dz / d) * step;
    keep.push(a);
  }
  s.arrows = keep;
}
