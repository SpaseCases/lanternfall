// Raider and ram brains (villagers' are in economy.ts since M5), and the one step every unit takes from its
// input. A brain only returns a UnitInput; the player's commands (the
// general, M4) produce the same shape and go through the same applyInput.

import { BAND, BREACH_SPREAD, CAPTURE, CROWD, DT, GENERAL, PLUNDER, RAIDER, RAIDERS, RAM, ROAD, SCOUT, SIEGE, SOLDIER_SPEED, TILE, GRID, VILLAGER, type RaiderRole } from './config.ts';
import { NEIGHBOURS, UNREACHABLE, buildingById, distAt, nextAt, landBlocked, leaveField, ramField, raiderField, villagerField, type FlowField } from './field.ts';
import { distToBuilding, findBuilding, tileCentre, tileIndex, tileOfMetres } from './grid.ts';
import { damageBuilding } from './combat.ts';
import { FLOOR } from './stairTower.ts';
import { leads } from './plunder.ts';
import { topSpeed } from './tactics.ts';
import { paceIn } from './weather.ts';
import { COBBLE, roadMask } from './roads.ts';
import { isOpenGate } from './walls.ts';
import { deckOf, deckTile, edgeOf, engineTowerAt, walksOf } from './walks.ts';
import { entersTower, moveInside, stairTowerAt, towerOf } from './stairs.ts';
import type { Building, SimState, Unit, UnitInput } from './types.ts';

export const IDLE: UnitInput = { mx: 0, mz: 0, attack: -1 };

export function towards(u: Unit, x: number, z: number): UnitInput {
  const dx = x - u.x;
  const dz = z - u.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 0.05) return IDLE;
  const k = d < 0.5 ? d / 0.5 : 1;
  return { mx: (dx / d) * k, mz: (dz / d) * k, attack: -1 };
}

function tileOf(u: Unit): number {
  return tileIndex(tileOfMetres(u.x), tileOfMetres(u.z));
}

/** Adds a crowding push to an input (applyInput clamps the length). */
export function pushed(input: UnitInput, px: number, pz: number): UnitInput {
  if (px === 0 && pz === 0) return input;
  const w = input.attack >= 0 ? CROWD.pushWhileAttacking : CROWD.push;
  return { mx: input.mx + px * w, mz: input.mz + pz * w, attack: input.attack };
}

/**
 * Raiders follow the shared flow field to the keep. A building on the way
 * gets attacked when it's in reach. A raider standing at a wall also hits
 * it if breaking through here costs no more than BREACH_SPREAD over the
 * band's best way in, so a band works a stretch of wall, not one segment.
 * 8: `goal`: a building to make for instead of the raid's target, or -2 to go home.
 */
export function raiderBrain(s: SimState, u: Unit, px = 0, pz = 0, goal = -1): UnitInput {
  // M6: a frontier raid marches on its region's outpost, and leaves when it has fallen.
  let raid = null;
  for (const r of s.raids) if (r.id === u.raid) raid = r;
  const t = tileOf(u);
  const f = raid && ((raid.leaving && goal < 0) || goal === -2) ? leaveField(s, t) : goal >= 0 ? raiderField(s, goal, t) : raiderField(s, raid ? raid.target : -1, t);
  if (!f) return IDLE;
  let n = nextAt(f, t);
  let attack: Building | null = null;
  if (nearBuilding(s, t)) {
    const pick = pickAtWall(s, u, f, t);
    n = pick.n;
    attack = pick.attack;
  }
  if (n < 0 && !attack) return pushed(IDLE, px, pz);
  if (!attack && s.grid[n]) {
    const b = buildingById(s, s.grid[n]!);
    if (b && !isOpenGate(b) && distToBuilding(b, u.x, u.z) <= RAIDER.reach) attack = b;
  }
  if (attack) return pushed({ mx: 0, mz: 0, attack: attack.id }, px, pz);
  const nx = n % GRID;
  const ny = (n - nx) / GRID;
  return pushed(towards(u, tileCentre(nx) + u.ox, tileCentre(ny) + u.oz), px, pz);
}

function nearBuilding(s: SimState, t: number): boolean {
  const tx = t % GRID;
  const ty = (t - tx) / GRID;
  for (const [dx, dy] of NEIGHBOURS) {
    const nx = tx + dx;
    const ny = ty + dy;
    if (nx >= 0 && ny >= 0 && nx < GRID && ny < GRID && s.grid[ny * GRID + nx]) return true;
  }
  return false;
}

/** The best next tile, plus a building in reach that's close enough in cost to hit instead. */
function pickAtWall(s: SimState, u: Unit, f: FlowField, t: number): { n: number; attack: Building | null } {
  const tx = t % GRID;
  const ty = (t - tx) / GRID;
  let best = -1;
  let bestCost = UNREACHABLE;
  let wall: Building | null = null;
  let wallCost = UNREACHABLE;
  for (const [dx, dy, mul] of NEIGHBOURS) {
    const nx = tx + dx;
    const ny = ty + dy;
    if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
    if (dx !== 0 && dy !== 0 && (f.solid[ny * GRID + tx] || f.solid[ty * GRID + nx])) continue;
    const nb = ny * GRID + nx;
    const e = f.cost[nb]!;
    const dn = distAt(f, nb);
    if (e < 0 || dn >= UNREACHABLE) continue;
    const c = e * (mul / 10) + dn;
    if (c < bestCost) {
      bestCost = c;
      best = nb;
    }
    const id = s.grid[nb]!;
    if (id && c < wallCost) {
      const b = buildingById(s, id);
      if (b && !isOpenGate(b) && distToBuilding(b, u.x, u.z) <= RAIDER.reach) {
        wall = b;
        wallCost = c;
      }
    }
  }
  if (wall && wallCost <= bestCost + BREACH_SPREAD) return { n: best, attack: wall };
  return { n: best, attack: null };
}

/** The test ram rolls to the keep through open ground and gates, and only ever hits gates. */
export function ramBrain(s: SimState, u: Unit): UnitInput {
  const t = tileOf(u);
  const f = ramField(s, t);
  if (!f) return IDLE;
  const n = nextAt(f, t);
  if (n < 0) return IDLE;
  const id = s.grid[n]!;
  if (id) {
    const b = buildingById(s, id);
    if (!b || b.kind !== 'gate') return IDLE; // at the keep: nothing left for it to hit
    if (isOpenGate(b)) return towards(u, tileCentre(n % GRID), tileCentre((n - (n % GRID)) / GRID)); // 7c: rolls through
    if (distToBuilding(b, u.x, u.z) <= RAM.reach) return { mx: 0, mz: 0, attack: b.id };
  }
  const nx = n % GRID;
  const ny = (n - nx) / GRID;
  return towards(u, tileCentre(nx), tileCentre(ny));
}

export function onFootprint(u: Unit, b: Building): boolean {
  return distToBuilding(b, u.x, u.z) === 0;
}

/** Walks a villager toward a building through open ground and gates. */
export function walkTo(s: SimState, u: Unit, b: Building): UnitInput {
  const t = tileOf(u);
  const n = nextAt(villagerField(s, b, t), t);
  if (n < 0) return IDLE;
  const nx = n % GRID;
  const ny = (n - nx) / GRID;
  return towards(u, tileCentre(nx) + u.ox * 0.6, tileCentre(ny) + u.oz * 0.6);
}

const SPEED = { villager: VILLAGER.speed, raider: RAIDER.speed, ram: RAM.speed, general: GENERAL.walk, soldier: SOLDIER_SPEED, scout: SCOUT.speed };
/** 8: raiders by role; a broken band runs. */
function raiderSpeed(s: SimState, u: Unit): number {
  const v = RAIDERS[u.role as RaiderRole].speed;
  if (u.prey >= 0) return Math.max(v, PLUNDER.dash); // 29: after a villager
  const way = s.general.captive?.way;
  if (way?.up && (way.by === u.id || way.mate === u.id)) {
    // 9: a man in armour between two of them, at the slower one's pace: the one behind closes up to `gap`, the one in front waits for him.
    const o = s.units.find((m) => m.id === (way.by === u.id ? way.mate : way.by));
    if (!o) return v * CAPTURE.pace;
    const pace = Math.min(v, RAIDERS[o.role as RaiderRole].speed) * CAPTURE.pace;
    const over = Math.sqrt((o.x - u.x) ** 2 + (o.z - u.z) ** 2) - CAPTURE.gap;
    return pace * (way.by === u.id ? Math.max(0.3, Math.min(1, 1 - (over - 0.4) / 1.5)) : Math.max(0, Math.min(1.35, 1 + over * 1.5)));
  }
  if (u.dest === -2 && u.raid >= 0 && u.carry > 0) return v * PLUNDER.pace; // 29
  if (u.dest === -2 && u.raid >= 0 && leads(s, u)) return Math.min(v * PLUNDER.pace, VILLAGER.speed * 0.9);
  return u.role !== 'rider' && s.raids.some((r) => r.id === u.raid && r.broke) ? v * BAND.fleeing : v;
}

/**
 * Attackers can't step onto a building's tile (villagers walk into the keep, their job and gates).
 * The general (M4) and soldiers (M7) walk through gates but not into anything else.
 */
function blocks(s: SimState, u: Unit, x: number, z: number, from: number): boolean {
  const t = tileIndex(tileOfMetres(x), tileOfMetres(z));
  if (t === from) return false;
  // 6c: nobody walks into the river (but at a ford) or a mountain core; a unit already on one may walk off it.
  const land = landBlocked(s);
  if (land[t] && !land[from]) return true;
  if (u.kind === 'villager') return false;
  if (s.grid[t]! === 0) return false;
  const b = buildingById(s, s.grid[t]!);
  // 7c: an open gate lets anyone through, raiders and rams too.
  if (isOpenGate(b)) return false;
  return (u.kind !== 'general' && u.kind !== 'soldier' && u.kind !== 'scout') || b?.kind !== 'gate';

}

/** Moves a unit by (dx, dz) metres, one axis at a time so it slides along a wall instead of entering it. */
export function moveBy(s: SimState, u: Unit, dx: number, dz: number): void {
  // 7j: on a ladder nobody moves; up top a man keeps to the floor (both axes at once, so he can
  // walk a diagonal walk through its corners), else slides along it.
  if (u.climbTo >= 0) return;
  const driven = u.kind === 'general' && s.general.driven;
  if (u.tw < 0 && driven && !s.general.mounted) u.tw = entersTower(walksOf(s).towers, u.x + dx, u.z + dz, u.up);
  if (u.tw >= 0) {
    // 7m: in a stair tower its walls and floors decide, not tiles.
    const b = towerOf(s, u.tw);
    if (!b) return; // stepWalks drops him
    if (u.up) {
      u.up = false;
      u.h = FLOOR;
    }
    moveInside(u, b, walksOf(s).nodes.get(tileIndex(b.x, b.y))!.tower!.plan, dx, dz, driven);
    return;
  }
  if (u.up) {
    const edge = edgeOf(u);
    const here = deckTile(s, u.x, u.z, edge);
    // On along the floor he's on: a small tower's is higher than the wall's walk (a ladder joins them).
    const ok = (x: number, z: number): boolean => {
      const t = deckTile(s, x, z, edge);
      return t >= 0 && (here < 0 || Math.abs(deckOf(s, t) - deckOf(s, here)) < 0.5) && !stairTowerAt(s, tileOfMetres(x), tileOfMetres(z)) && engineTowerAt(s, t) === engineTowerAt(s, here);
    };
    if (ok(u.x + dx, u.z + dz)) {
      u.x += dx;
      u.z += dz;
    } else if (ok(u.x + dx, u.z)) u.x += dx;
    else if (ok(u.x, u.z + dz)) u.z += dz;
    return;
  }
  const max = GRID * TILE - 0.01;
  const from = tileOf(u);
  const x = Math.min(max, Math.max(0, u.x + dx));
  if (!blocks(s, u, x, u.z, from)) u.x = x;
  const z = Math.min(max, Math.max(0, u.z + dz));
  if (!blocks(s, u, u.x, z, from)) u.z = z;
}

/** The one place a unit moves and attacks, whoever drives it. */
export function applyInput(s: SimState, u: Unit, input: UnitInput): void {
  // Villagers walk faster on a road (raiders and rams don't care).
  const road = u.kind === 'villager' ? roadMask(s)[tileOf(u)]! : 0;
  const speed = road ? SPEED.villager * (road === COBBLE ? ROAD.cobbleSpeed : ROAD.villagerSpeed) : u.kind === 'soldier' ? topSpeed(s.squads.find((q) => q.id === u.squad)) : u.role ? raiderSpeed(s, u) : SPEED[u.kind];
  const pace = (u.kind === 'ram' ? SIEGE.speed[u.engine || 'ram'] : speed) * paceIn(s); // 9h: heavy snow
  let mx = input.mx;
  let mz = input.mz;
  const len = Math.sqrt(mx * mx + mz * mz);
  if (len > 1) {
    mx /= len;
    mz /= len;
  }
  moveBy(s, u, mx * pace * DT, mz * pace * DT);
  if (u.attackCd > 0) u.attackCd--;
  if (input.attack < 0 || u.attackCd > 0 || u.kind === 'villager') return;
  const b = findBuilding(s, input.attack);
  if (!b) return;
  if (u.kind === 'raider' && distToBuilding(b, u.x, u.z) <= RAIDER.reach + 0.05) {
    damageBuilding(s, b, RAIDER.damage);
    u.attackCd = RAIDER.attackTicks;
  } else if (u.kind === 'ram' && u.engine === 'ram' && b.kind === 'gate' && distToBuilding(b, u.x, u.z) <= RAM.reach + 0.05) {
    damageBuilding(s, b, RAM.damage);
    u.attackCd = RAM.attackTicks;
  }
}
