// Villager and raider brains, and the one step every unit takes from its
// input. A brain only returns a UnitInput; the player's commands (the
// general, M4) produce the same shape and go through the same applyInput.

import { BUILDINGS, DT, JOBS, RAIDER, STEP_COST, TICK_HZ, TILE, GRID, VILLAGER } from './config.ts';
import { UNREACHABLE, NEIGHBOURS, raiderField, villagerField } from './field.ts';
import { distToBuilding, findBuilding, keepOf, tileCentre, tileIndex, tileOfMetres } from './grid.ts';
import { damageBuilding } from './combat.ts';
import type { Building, SimState, Unit, UnitInput } from './types.ts';

export const IDLE: UnitInput = { mx: 0, mz: 0, attack: -1 };

/** How many tenths-of-a-tile a raider would walk in the time it takes to break `b`. */
export function breakCost(b: Building): number {
  const seconds = (BUILDINGS[b.kind].hp / RAIDER.damage) * (RAIDER.attackTicks / TICK_HZ);
  return Math.round(((seconds * RAIDER.speed) / TILE) * STEP_COST);
}

function towards(u: Unit, x: number, z: number): UnitInput {
  const dx = x - u.x;
  const dz = z - u.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 0.05) return IDLE;
  const k = d < 0.5 ? d / 0.5 : 1;
  return { mx: (dx / d) * k, mz: (dz / d) * k, attack: -1 };
}

/**
 * The best next tile from where the unit stands on a field: the neighbour
 * with the lowest (step cost + its field value), or -1 if nothing is reachable.
 */
function nextTile(u: Unit, field: Float64Array, enter: (t: number) => number, corner: (t: number) => boolean): number {
  const tx = tileOfMetres(u.x);
  const ty = tileOfMetres(u.z);
  let best = -1;
  let bestCost = UNREACHABLE;
  for (const [dx, dy, mul] of NEIGHBOURS) {
    const nx = tx + dx;
    const ny = ty + dy;
    if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
    if (dx !== 0 && dy !== 0 && (corner(tileIndex(nx, ty)) || corner(tileIndex(tx, ny)))) continue;
    const n = tileIndex(nx, ny);
    const e = enter(n);
    if (e < 0 || field[n]! >= UNREACHABLE) continue;
    const c = (e * mul) / 10 + field[n]!;
    if (c < bestCost) {
      bestCost = c;
      best = n;
    }
  }
  return best;
}

export function raiderBrain(s: SimState, u: Unit): UnitInput {
  const keep = keepOf(s);
  if (!keep) return IDLE;
  const field = raiderField(s, keep, breakCost);
  const byTile = (t: number): Building | null => {
    const id = s.grid[t]!;
    return id ? findBuilding(s, id) : null;
  };
  const n = nextTile(
    u, field,
    (t) => {
      const b = byTile(t);
      return b ? STEP_COST + breakCost(b) : STEP_COST;
    },
    (t) => s.grid[t]! !== 0,
  );
  if (n < 0) return IDLE;
  const target = byTile(n);
  if (target) {
    if (distToBuilding(target, u.x, u.z) <= RAIDER.reach) return { mx: 0, mz: 0, attack: target.id };
  }
  const nx = n % GRID;
  const ny = (n - nx) / GRID;
  return towards(u, tileCentre(nx) + u.ox, tileCentre(ny) + u.oz);
}

function onFootprint(u: Unit, b: Building): boolean {
  return distToBuilding(b, u.x, u.z) === 0;
}

/** Walks a villager toward a building through open ground and gates. */
function walkTo(s: SimState, u: Unit, b: Building): UnitInput {
  const field = villagerField(s, b);
  const passable = (t: number): boolean => {
    const id = s.grid[t]!;
    return id === 0 || id === b.id || findBuilding(s, id)?.kind === 'gate';
  };
  const n = nextTile(u, field, (t) => (passable(t) ? STEP_COST : -1), (t) => !passable(t));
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

/** The one place a unit moves and attacks, whoever drives it. */
export function applyInput(s: SimState, u: Unit, input: UnitInput): void {
  const speed = u.kind === 'raider' ? RAIDER.speed : VILLAGER.speed;
  let mx = input.mx;
  let mz = input.mz;
  const len = Math.sqrt(mx * mx + mz * mz);
  if (len > 1) {
    mx /= len;
    mz /= len;
  }
  const max = GRID * TILE - 0.01;
  u.x = Math.min(max, Math.max(0, u.x + mx * speed * DT));
  u.z = Math.min(max, Math.max(0, u.z + mz * speed * DT));
  if (u.attackCd > 0) u.attackCd--;
  if (input.attack >= 0 && u.attackCd <= 0 && u.kind === 'raider') {
    const b = findBuilding(s, input.attack);
    if (b && distToBuilding(b, u.x, u.z) <= RAIDER.reach + 0.05) {
      damageBuilding(s, b, RAIDER.damage);
      u.attackCd = RAIDER.attackTicks;
    }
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
