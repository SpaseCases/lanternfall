// Villager and raider brains, and the one step every unit takes from its
// input. A brain only returns a UnitInput; the player's commands (the
// general, M4) produce the same shape and go through the same applyInput.

import { BREACH_SPREAD, BUILDINGS, CROWD, DT, GENERAL, JOBS, RAIDER, RAM, ROAD, TICK_HZ, TILE, GRID, VILLAGER } from './config.ts';
import { NEIGHBOURS, UNREACHABLE, buildingById, ramField, raiderField, villagerField, type FlowField } from './field.ts';
import { distToBuilding, findBuilding, keepOf, tileCentre, tileIndex, tileOfMetres } from './grid.ts';
import { damageBuilding } from './combat.ts';
import { isRoad } from './roads.ts';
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
function pushed(input: UnitInput, px: number, pz: number): UnitInput {
  if (px === 0 && pz === 0) return input;
  const w = input.attack >= 0 ? CROWD.pushWhileAttacking : CROWD.push;
  return { mx: input.mx + px * w, mz: input.mz + pz * w, attack: input.attack };
}

/**
 * Raiders follow the shared flow field to the keep. A building on the way
 * gets attacked when it's in reach. A raider standing at a wall also hits
 * it if breaking through here costs no more than BREACH_SPREAD over the
 * band's best way in, so a band works a stretch of wall, not one segment.
 */
export function raiderBrain(s: SimState, u: Unit, px = 0, pz = 0): UnitInput {
  const f = raiderField(s);
  if (!f) return IDLE;
  const t = tileOf(u);
  let n = f.next[t]!;
  let attack: Building | null = null;
  if (nearBuilding(s, t)) {
    const pick = pickAtWall(s, u, f, t);
    n = pick.n;
    attack = pick.attack;
  }
  if (n < 0 && !attack) return pushed(IDLE, px, pz);
  if (!attack && s.grid[n]) {
    const b = buildingById(s, s.grid[n]!);
    if (b && distToBuilding(b, u.x, u.z) <= RAIDER.reach) attack = b;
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
    if (e < 0 || f.dist[nb]! >= UNREACHABLE) continue;
    const c = e * (mul / 10) + f.dist[nb]!;
    if (c < bestCost) {
      bestCost = c;
      best = nb;
    }
    const id = s.grid[nb]!;
    if (id && c < wallCost) {
      const b = buildingById(s, id);
      if (b && distToBuilding(b, u.x, u.z) <= RAIDER.reach) {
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
  const f = ramField(s);
  if (!f) return IDLE;
  const n = f.next[tileOf(u)]!;
  if (n < 0) return IDLE;
  const id = s.grid[n]!;
  if (id) {
    const b = buildingById(s, id);
    if (!b || b.kind !== 'gate') return IDLE; // at the keep: nothing left for it to hit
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
  const n = villagerField(s, b).next[tileOf(u)]!;
  if (n < 0) return IDLE;
  const nx = n % GRID;
  const ny = (n - nx) / GRID;
  return towards(u, tileCentre(nx) + u.ox * 0.6, tileCentre(ny) + u.oz * 0.6);
}

/** Villager jobs: walk to work, work, carry the load to the keep; shelter in the keep during raids. */
export function villagerBrain(s: SimState, u: Unit, raidOn: boolean): UnitInput {
  const keep = keepOf(s);
  if (!keep) return IDLE;
  if (raidOn && u.task !== 'sheltered') u.task = 'shelter';
  if (!raidOn && (u.task === 'shelter' || u.task === 'sheltered')) u.task = 'idle';

  if (u.task === 'shelter') {
    if (onFootprint(u, keep)) {
      deposit(s, u);
      u.task = 'sheltered';
      return IDLE;
    }
    return walkTo(s, u, keep);
  }
  if (u.task === 'sheltered') return IDLE;

  const job = u.job >= 0 ? findBuilding(s, u.job) : null;
  if (u.task === 'idle') {
    if (u.carry > 0) u.task = 'toKeep';
    else if (job) u.task = 'toWork';
    else return IDLE;
  }
  if (u.task === 'toWork') {
    if (!job) {
      u.task = 'idle';
      return IDLE;
    }
    if (onFootprint(u, job)) {
      u.task = 'work';
      u.timer = JOBS[job.kind]?.workTicks ?? TICK_HZ;
      return IDLE;
    }
    return walkTo(s, u, job);
  }
  if (u.task === 'work') {
    if (!job) {
      u.task = 'idle';
      return IDLE;
    }
    if (--u.timer <= 0) {
      const j = JOBS[job.kind];
      if (j) {
        u.carryRes = j.res;
        u.carry = j.amount;
      }
      u.task = 'toKeep';
    }
    return IDLE;
  }
  // toKeep
  if (onFootprint(u, keep)) {
    deposit(s, u);
    u.task = job ? 'toWork' : 'idle';
    return IDLE;
  }
  return walkTo(s, u, keep);
}

function deposit(s: SimState, u: Unit): void {
  if (u.carryRes === 'wood') s.wood += u.carry;
  else if (u.carryRes === 'stone') s.stone += u.carry;
  u.carry = 0;
  u.carryRes = null;
}

const SPEED = { villager: VILLAGER.speed, raider: RAIDER.speed, ram: RAM.speed, general: GENERAL.walk };

/**
 * Attackers can't step onto a building's tile (villagers walk into the keep, their job and gates).
 * The general (M4) walks through gates but not into anything else.
 */
function blocks(s: SimState, u: Unit, x: number, z: number, from: number): boolean {
  if (u.kind === 'villager') return false;
  const t = tileIndex(tileOfMetres(x), tileOfMetres(z));
  if (t === from || s.grid[t]! === 0) return false;
  return u.kind !== 'general' || buildingById(s, s.grid[t]!)?.kind !== 'gate';
}

/** Moves a unit by (dx, dz) metres, one axis at a time so it slides along a wall instead of entering it. */
export function moveBy(s: SimState, u: Unit, dx: number, dz: number): void {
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
  const speed = u.kind === 'villager' && isRoad(s, tileOf(u)) ? SPEED.villager * ROAD.villagerSpeed : SPEED[u.kind];
  let mx = input.mx;
  let mz = input.mz;
  const len = Math.sqrt(mx * mx + mz * mz);
  if (len > 1) {
    mx /= len;
    mz /= len;
  }
  moveBy(s, u, mx * speed * DT, mz * speed * DT);
  if (u.attackCd > 0) u.attackCd--;
  if (input.attack < 0 || u.attackCd > 0 || u.kind === 'villager') return;
  const b = findBuilding(s, input.attack);
  if (!b) return;
  if (u.kind === 'raider' && distToBuilding(b, u.x, u.z) <= RAIDER.reach + 0.05) {
    damageBuilding(s, b, RAIDER.damage);
    u.attackCd = RAIDER.attackTicks;
  } else if (u.kind === 'ram' && b.kind === 'gate' && distToBuilding(b, u.x, u.z) <= RAM.reach + 0.05) {
    damageBuilding(s, b, RAM.damage);
    u.attackCd = RAM.attackTicks;
  }
}

/** Assigns idle villagers without a job to the first workplace with room. */
export function assignJobs(s: SimState): void {
  for (const u of s.units) {
    if (u.kind !== 'villager' || u.job >= 0) continue;
    for (const b of s.buildings) {
      const slots = BUILDINGS[b.kind].workers;
      if (slots > 0 && b.workers.length < slots) {
        b.workers.push(u.id);
        u.job = b.id;
        break;
      }
    }
  }
}
