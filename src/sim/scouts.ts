// 7h: scouts. A hidden region is asked for (the 'scout' command); a free villager sets out from a
// scout post, watches the region from a spot he can walk to (clear of a held camp), reports what's
// there and lifts its fog, then goes home and back to work. A foe who comes near sends him
// running; raiders and bandits who catch him kill him.
//
// His state sits in the unit's villager fields (types.ts, Unit): job, node, plant, timer.

import { GOOD_WORD } from './larder.ts';
import { CAMP, GRID, HOLD, LORDS, ORES, SCOUT, TILE, VILLAGER } from './config.ts';
import { removeVillager } from './economy.ts';
import { UNREACHABLE, distAt, landBlocked, nextAt, tileField } from './field.ts';
import { distToBuilding, findBuilding, tileIndex, tileOfMetres } from './grid.ts';
import { addScout, emit } from './state.ts';
import { valleyOf } from './territory.ts';
import { campLord, standing } from './warlords.ts';
import type { Building, SimState, Unit, UnitInput } from './types.ts';
import { IDLE, towards } from './units.ts';

const posts = (s: SimState): Building[] => s.buildings.filter((b) => b.kind === 'scoutpost' && b.work === 0);
const tileAt = (u: Unit): number => tileIndex(tileOfMetres(u.x), tileOfMetres(u.z));
/** The tile before a post's door, on its south side. */
const doorOf = (b: Building): number => tileIndex(b.x, Math.min(GRID - 1, b.y + 2));

/** Is a scout asked for or on his way to region r? */
export const scoutBound = (s: SimState, r: number): boolean => s.scouting.includes(r) || s.units.some((u) => u.kind === 'scout' && u.node === r);

/** Why region r can't be scouted now, or null. */
export function scoutProblem(s: SimState, r: number): string | null {
  const st = s.regions[r];
  if (!s.territory || !st) return 'There is no land there to scout.';
  if (st.revealed) return 'This land is scouted already.';
  if (!posts(s).length) return 'Build a scout post first: scouts set out from there.';
  if (!valleyOf(s).regions[r]!.neighbours.some((n) => s.regions[n]!.revealed)) return 'Too far into the unknown: scout the land on the way first.';
  return null;
}

/** The 'scout' command: ask for a scout to region r, or call it off. */
export function sendScout(s: SimState, r: number, on: boolean): void {
  if (!on) {
    s.scouting = s.scouting.filter((q) => q !== r);
    for (const u of s.units) if (u.kind === 'scout' && u.node === r) u.node = -1;
    return;
  }
  const why = scoutProblem(s, r);
  if (why) emit(s, 'denied', why);
  else if (!scoutBound(s, r)) s.scouting.push(r);
}

/** Where a scout from the post's door watches region r: a tile he can walk to, near its heart but clear of a held camp; -1 if there's none. */
function lookout(s: SimState, r: number, door: number): number {
  const reg = valleyOf(s).regions[r]!;
  const regionOf = valleyOf(s).regionOf;
  const blocked = landBlocked(s);
  const want = s.regions[r]!.camp === 'held' ? (standing(s, r) ? HOLD : CAMP).aggro + SCOUT.clear : 3;
  const field = tileField(s, door, tileIndex(reg.hx, reg.hy));
  let best = -1;
  let score = Infinity;
  for (let t = 0; t < GRID * GRID; t++) {
    if (regionOf[t] !== r || blocked[t] || s.grid[t]) continue;
    const dx = (t % GRID) - reg.hx;
    const dy = Math.floor(t / GRID) - reg.hy;
    const off = Math.sqrt(dx * dx + dy * dy) - want;
    if (off < 0) continue;
    const d = distAt(field, t);
    if (d >= UNREACHABLE) continue;
    // Tiles off the ideal ring count as much as a tile's walk.
    const k = d / 10 + off * 2;
    if (k < score) (score = k), (best = t);
  }
  return best;
}

/** What a scout tells about region r. */
function report(s: SimState, r: number): string {
  const reg = valleyOf(s).regions[r]!;
  const found: string[] = [];
  for (const kind of ['stone', ...ORES] as const) if (s.nodes.some((n) => n.kind === kind && n.left > 0 && valleyOf(s).regionOf[n.t] === r)) found.push(GOOD_WORD[kind]);
  const bandits = s.units.filter((u) => u.kind === 'raider' && u.camp === r && u.hp > 0).length;
  // 8c: whose they are.
  const w = campLord(s, r);
  const who = !bandits ? 'no bandits' : !w ? `${bandits} bandits hold it` : standing(s, r) ? `the stronghold of ${LORDS[w.id].name}, ${bandits} men` : `${bandits} bandits hold it for ${LORDS[w.id].name}`;
  return `${reg.name} is scouted: ${who}, ${found.length ? found.length > 1 ? `${found.slice(0, -1).join(', ')} and ${found.at(-1)}` : found[0] : 'no stone or ore'} in the ground.`;
}

/** Once a tick: regions seen some other way drop off the list, and free scouts set out. */
export function stepScouts(s: SimState): void {
  if (!s.scouting.length) return;
  s.scouting = s.scouting.filter((r) => !s.regions[r]!.revealed);
  for (const b of posts(s)) {
    if (!s.scouting.length) return;
    if (s.units.filter((u) => u.kind === 'scout' && u.job === b.id).length >= SCOUT.perPost) continue;
    const door = doorOf(b);
    const x = ((door % GRID) + 0.5) * TILE;
    const z = (Math.floor(door / GRID) + 0.5) * TILE;
    // The nearest villager to the post, one without a job before one with.
    let pick: Unit | null = null;
    let pd = Infinity;
    let folk = 0;
    for (const u of s.units) {
      if (u.kind !== 'villager') continue;
      folk++;
      if (u.task === 'sheltered' || u.tw >= 0 || u.up) continue;
      const d = (u.x - x) ** 2 + (u.z - z) ** 2 + (u.job >= 0 ? 1e6 : 0);
      if (d < pd) (pd = d), (pick = u);
    }
    if (!pick || folk < 2) return;
    const r = s.scouting.shift()!;
    const spot = lookout(s, r, door);
    if (spot < 0) {
      emit(s, 'denied', `No scout can find a way to ${valleyOf(s).regions[r]!.name}.`);
      return;
    }
    const home = pick.home;
    removeVillager(s, pick);
    const u = addScout(s, x, z, b.id, r, spot);
    u.home = home;
    u.hunger = pick.hunger;
    emit(s, 'scoutSent', `A scout sets out for ${valleyOf(s).regions[r]!.name}.`);
  }
}

/** The nearest raider or ram's crew within r metres of a scout, or null. */
function threat(s: SimState, u: Unit, r: number): Unit | null {
  let best: Unit | null = null;
  let bd = r * r;
  for (const e of s.units) {
    if (e.kind !== 'raider' || e.hp <= 0) continue;
    const d = (e.x - u.x) ** 2 + (e.z - u.z) ** 2;
    if (d < bd) (bd = d), (best = e);
  }
  return best;
}

/** A scout's input for this tick. */
export function scoutBrain(s: SimState, u: Unit): UnitInput {
  const b = u.job >= 0 ? findBuilding(s, u.job) : null;
  if (u.node >= 0 && s.regions[u.node]!.revealed) u.node = -1; // seen, by him or by someone else
  if (u.node >= 0 && threat(s, u, SCOUT.shy)) {
    emit(s, 'scoutLost', `A scout was driven off on the way to ${valleyOf(s).regions[u.node]!.name}.`, u);
    u.node = -1;
  }
  if (u.node < 0) {
    if (!b || distToBuilding(b, u.x, u.z) < 2.5) return home(u);
    return along(s, u, doorOf(b));
  }
  if (tileAt(u) !== u.plant) return along(s, u, u.plant);
  if (++u.timer < SCOUT.look) return IDLE;
  const msg = report(s, u.node);
  s.regions[u.node]!.revealed = true;
  s.territoryRev++;
  u.node = -1;
  emit(s, 'scouted', msg);
  return IDLE;
}

/** Back to being a villager. */
function home(u: Unit): UnitInput {
  u.kind = 'villager';
  u.hp = VILLAGER.hp;
  u.job = -1;
  u.node = -1;
  u.plant = -1;
  u.prey = -1;
  u.timer = 0;
  u.task = 'idle';
  return IDLE;
}

function along(s: SimState, u: Unit, goal: number): UnitInput {
  const t = tileAt(u);
  const n = t === goal ? goal : nextAt(tileField(s, goal, t), t);
  if (n < 0) return IDLE;
  return towards(u, ((n % GRID) + 0.5) * TILE + u.ox * 0.5, (Math.floor(n / GRID) + 0.5) * TILE + u.oz * 0.5);
}

/** The scout a raider or bandit goes for: the nearest within SCOUT.seen, or null. */
export function scoutNear(s: SimState, r: Unit): Unit | null {
  if (r.kind !== 'raider') return null;
  let best: Unit | null = null;
  let bd = SCOUT.seen ** 2;
  for (const u of s.units) {
    if (u.kind !== 'scout' || u.hp <= 0) continue;
    const d = (u.x - r.x) ** 2 + (u.z - r.z) ** 2;
    if (d < bd) (bd = d), (best = u);
  }
  return best;
}
