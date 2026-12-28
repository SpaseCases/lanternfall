// 8a: the winter siege. The army camps out of range of everything you own, builds its engines there,
// then attacks: rams go for the gates, siege towers and ladders put men on the wall walk, catapults
// break a stretch of wall, and the trebuchet throws from the camp until somebody rides out at it.
//
// The army is a raid (raids.ts, raiderTactics.ts) with `siege` set. Its engines are units of kind 'ram'
// with `engine` saying which. raiderTactics.ts calls startCamp and planClimbs; sim.ts asks engineBrain
// and topBrain for inputs and calls stepLadders once a tick.

import { EDGES, ENGINE, GRID, SIEGE, SIEGE_SHOT, TICK_HZ, TILE, type SiegeEngine } from './config.ts';
import { buildingById, distAt, landBlocked, nextAt, raiderField, tileField, UNREACHABLE } from './field.ts';
import { damageBuilding } from './combat.ts';
import { burns, setAlight } from './fire.ts';
import { buildingAt, buildingCentre, distToBuilding, inGrid, keepOf, tileIndex, tileOfMetres } from './grid.ts';
import { isAlight } from './nightCamp.ts';
import { randRange } from './rng.ts';
import { addRaider, emit } from './state.ts';
import { openGround } from './stairs.ts';
import { indoors } from './home.ts';
import type { Building, Ladder, Raid, Shot, SimState, Unit, UnitInput } from './types.ts';
import { IDLE, pushed, ramBrain, towards } from './units.ts';
import { isHigh, nodeOf, offGround, startClimb, toward, walkTop } from './walks.ts';
import { isOpenGate } from './walls.ts';

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const DEFENCE = new Set<Building['kind']>(['wall', 'gate', 'tower', 'stairtower', 'enginetower']);
export const isDefence = (b: Building): boolean => DEFENCE.has(b.kind);

const tileAt = (x: number, z: number): number => tileIndex(tileOfMetres(x), tileOfMetres(z));
const midX = (t: number): number => ((t % GRID) + 0.5) * TILE;
const midZ = (t: number): number => (Math.floor(t / GRID) + 0.5) * TILE;
const dist = (ax: number, az: number, bx: number, bz: number): number => Math.sqrt((ax - bx) ** 2 + (az - bz) ** 2);

export const ENGINE_SAY: Record<SiegeEngine, string> = { ram: 'a ram', tower: 'a siege tower', catapult: 'a catapult', trebuchet: 'a trebuchet' };

// ---------- the camp ----------

/** 32: the siege's other camp, beaten or not, or undefined when it has only the one. */
export const twinOf = (s: SimState, raid: Raid): Raid | undefined => (raid.twin < 0 ? undefined : s.raids.find((r) => r.id === raid.twin));

/** The army is at its camp: it starts on its engines, each on open ground of its own round the fires. */
export function startCamp(s: SimState, raid: Raid): void {
  const walls = s.buildings.filter(isDefence);
  const stone = walls.some((b) => b.kind === 'wall' && b.grade > 0 && b.work <= 0);
  const gate = walls.some((b) => b.kind === 'gate');
  // What's no use against this town isn't built: no siege tower without a stone wall to dock at, no ram without a gate.
  const kit = raid.engines.filter((e) => (e === 'tower' ? stone : e === 'ram' ? gate : true));
  raid.engines = [];
  const used: [number, number][] = [];
  const land = landBlocked(s);
  for (const e of kit) {
    // Rings of spots round the camp, nearest first.
    for (let k = 0, ok = false; k < 60 && !ok; k++) {
      const r = 7 + Math.floor(k / 12) * 4;
      const a = SPOT[(k * 5) % 12]!;
      const x = raid.gx + a[0] * r;
      const z = raid.gz + a[1] * r;
      const [tx, ty] = [tileOfMetres(x), tileOfMetres(z)];
      if (!inGrid(tx, ty) || land[tileIndex(tx, ty)] || s.grid[tileIndex(tx, ty)]) continue;
      if (used.some((u) => dist(u[0], u[1], x, z) < 6)) continue;
      if (e === 'trebuchet' && walls.some((b) => distToBuilding(b, x, z) < SIEGE.clear - 6)) continue;
      const u = addRaider(s, x, z, Math.round(SIEGE.hp[e] * SIEGE.raw), raid.id, 'ram', 'axe', e);
      u.timer = SIEGE.build[e];
      u.ox = u.oz = 0;
      raid.size++;
      raid.alive++;
      used.push([x, z]);
      ok = true;
    }
  }
  const names = [...new Set(kit)].map((e) => ENGINE_SAY[e]);
  if (raid.ladders) names.push('ladders');
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]!}` : names[0];
  const other = twinOf(s, raid); // 32
  const made = other && other.phase !== 'march' ? `The besiegers have made a second camp${raid.seen ? `, to the ${EDGES[raid.edge]!}` : ', and nobody has seen where'}.` : 'The besiegers have made camp.';
  emit(s, 'siege', list ? `${made} They are building ${list}.` : made);
}
/** Twelve directions round a camp (no trig in the sim). */
const SPOT: readonly (readonly [number, number])[] = [
  [1, 0], [0.866, 0.5], [0.5, 0.866], [0, 1], [-0.5, 0.866], [-0.866, 0.5], [-1, 0], [-0.866, -0.5], [-0.5, -0.866], [0, -1], [0.5, -0.866], [0.866, -0.5],
];

// ---------- where the ladders and towers go ----------

/** The ground tile outside wall tile t (away from the keep), or -1. */
function outside(s: SimState, t: number, away: boolean): number {
  const keep = keepOf(s);
  if (!keep) return -1;
  const d = (g: number): number => ((g % GRID) - keep.x - 1) ** 2 + (Math.floor(g / GRID) - keep.y - 1) ** 2;
  let best = -1;
  for (const [dx, dy] of N4) {
    const [x, y] = [(t % GRID) + dx, Math.floor(t / GRID) + dy];
    if (!inGrid(x, y) || !openGround(s, x, y)) continue;
    const g = tileIndex(x, y);
    if (d(g) > d(t) !== away || (best >= 0 && d(g) > d(best) !== away)) continue;
    best = g;
  }
  return best;
}

/** The assault begins: every siege tower and ladder gets a stretch of wall near the camp, and most of the axes a place behind one. */
export function planClimbs(s: SimState, raid: Raid, axes: Unit[], towers: Unit[]): void {
  raid.climbs = [];
  const from = tileAt(raid.gx, raid.gz);
  const spots = s.buildings
    .filter((b) => b.kind === 'wall' && b.work <= 0)
    .map((b) => ({ b, t: tileIndex(b.x, b.y), d: distToBuilding(b, raid.gx, raid.gz) }))
    .sort((p, q) => p.d - q.d || p.b.id - q.b.id);
  if (!spots.length) return;
  const near = spots[0]!.d + SIEGE.front;
  const pick = (stone: boolean, tower: number): boolean => {
    for (const o of spots) {
      if (o.d > near) return false;
      if ((stone && !o.b.grade) || raid.climbs.some((c) => dist(midX(c.t), midZ(c.t), midX(o.t), midZ(o.t)) < SIEGE.apart)) continue;
      const g = outside(s, o.t, true);
      if (g < 0 || (!isHigh(s, o.t) && outside(s, o.t, false) < 0) || distAt(tileField(s, g, from), from) >= UNREACHABLE) continue;
      raid.climbs.push({ t: o.t, g, tower });
      return true;
    }
    return false;
  };
  for (const u of towers) if (pick(true, u.id)) u.plant = raid.climbs[raid.climbs.length - 1]!.g;
  for (let k = 0; k < raid.ladders; k++) if (!pick(false, -1)) break;
  if (!raid.climbs.length) return;
  const n = Math.round(axes.length * SIEGE.climbers);
  for (let k = 0; k < n; k++) axes[k]!.node = k % raid.climbs.length;
}

// ---------- ladders ----------

/** Once a tick: ladders go up, are pushed over, and go when their wall or tower is gone. */
export function stepLadders(s: SimState): void {
  if (!s.ladders.length) return;
  s.ladders = s.ladders.filter((l) => {
    const raid = s.raids.find((r) => r.id === l.raid);
    const c = raid?.climbs.find((o) => o.t === l.t);
    const wall = buildingAt(s, l.t % GRID, Math.floor(l.t / GRID));
    const up = l.tower < 0 || s.units.some((u) => u.id === l.tower && u.hp > 0);
    if (!raid || raid.done || !c || wall?.kind !== 'wall' || !up) {
      if (c) c.t = -1;
      return false;
    }
    if (l.gap > 0) l.gap--;
    if (l.down > 0) {
      l.down--;
      return true;
    }
    if (l.raising > 0) {
      // It takes a man at its foot to raise it.
      if (s.units.some((u) => u.raid === l.raid && u.kind === 'raider' && u.hp > 0 && !offGround(u) && dist(u.x, u.z, midX(l.g), midZ(l.g)) < 1.8)) l.raising--;
      return true;
    }
    if (l.tower >= 0) return true;
    // Pushed over by men up top, while nobody is on it and no raider is up there to stop them.
    let men = 0;
    for (const u of s.units) {
      if (u.hp <= 0) continue;
      if (u.kind === 'raider' && u.climbTo >= 0 && !u.up && dist(u.x, u.z, midX(l.g), midZ(l.g)) < 1.8) return true;
      if (!u.up || u.climbTo >= 0) continue;
      const d = dist(u.x, u.z, midX(l.t), midZ(l.t));
      if (u.kind === 'raider' && d < 2.2) return true;
      if ((u.kind === 'soldier' || u.kind === 'general') && d < 2) men++;
    }
    if (!men) return true;
    l.shove += Math.min(2, men);
    if (l.shove < SIEGE.shove) return true;
    l.shove = 0;
    l.falls++;
    l.down = SIEGE.lies;
    l.raising = SIEGE.raise;
    for (const u of s.units) if (u.kind === 'raider' && u.raid === l.raid && !offGround(u) && dist(u.x, u.z, midX(l.g), midZ(l.g)) < 1.5) u.hp -= SIEGE.fallHurt;
    if (l.falls < SIEGE.falls) return true;
    c.t = -1;
    return false;
  });
}

/** Where a man up top goes to push a ladder over: the wall tile it stands against, or null. */
export function ladderNear(s: SimState, u: Unit): [number, number] | null {
  let best: [number, number] | null = null;
  let bd: number = SIEGE.top;
  for (const l of s.ladders) {
    if (l.tower >= 0 || l.down > 0 || l.raising > 0) continue;
    const d = dist(u.x, u.z, midX(l.t), midZ(l.t));
    if (d < bd) (bd = d), (best = [midX(l.t), midZ(l.t)]);
  }
  return best;
}

const ladderAt = (s: SimState, t: number): Ladder | undefined => s.ladders.find((l) => l.t === t);

/** An axe with a place behind a ladder or a siege tower; null: that's over, he fights on like the others. */
export function climberBrain(s: SimState, u: Unit, raid: Raid, px: number, pz: number): UnitInput | null {
  const c = raid.climbs[u.node];
  if (!c || c.t < 0) {
    // His ladder is broken: to the next one that isn't, else to the breach.
    u.node = raid.climbs.findIndex((o) => o.t >= 0);
    return u.node < 0 ? null : pushed(IDLE, px, pz);
  }
  const d = dist(u.x, u.z, midX(c.g), midZ(c.g));
  let l = ladderAt(s, c.t);
  if (c.tower >= 0 && !l) {
    // Behind the siege tower until it's at the wall.
    const m = s.units.find((o) => o.id === c.tower && o.hp > 0);
    if (!m) {
      c.t = -1;
      return pushed(IDLE, px, pz);
    }
    const gap = dist(u.x, u.z, m.x, m.z);
    if (gap < 4) return pushed(IDLE, px, pz);
    const slow = gap < 9 ? 0.5 : 1;
    const i = goTile(s, u, tileAt(m.x, m.z));
    return pushed({ mx: i.mx * slow, mz: i.mz * slow, attack: -1 }, px, pz);
  }
  const reach = c.tower >= 0 ? 2.8 : 1.3;
  // Only the next man up goes to the foot; the others wait out of reach of the blades on the wall.
  if (d < SIEGE.wait + 1 && s.units.some((o) => o.id < u.id && o.raid === u.raid && o.kind === 'raider' && o.node === u.node && o.role === 'axe' && o.hp > 0 && dist(o.x, o.z, midX(c.g), midZ(c.g)) < SIEGE.wait + 2)) {
    if (d >= SIEGE.wait) return pushed(IDLE, px, pz);
    return pushed({ mx: (u.x - midX(c.t)) / (d + 2), mz: (u.z - midZ(c.t)) / (d + 2), attack: -1 }, px, pz);
  }
  if (d > reach) return pushed(goTile(s, u, c.g), px, pz);
  if (!l) {
    l = { id: s.nextId++, raid: raid.id, t: c.t, g: c.g, tower: -1, raising: SIEGE.raise, gap: 0, down: 0, shove: 0, falls: 0 };
    s.ladders.push(l);
  }
  if (l.raising > 0 || l.down > 0 || l.gap > 0) return pushed(IDLE, px * 0.4, pz * 0.4);
  // Up he goes: onto the walk, or over a palisade to the ground behind it.
  const to = isHigh(s, c.t) ? c.t : outside(s, c.t, false);
  if (to < 0) {
    c.t = -1;
    return IDLE;
  }
  startClimb(s, u, to);
  l.gap = SIEGE.gap;
  if (l.tower >= 0) {
    u.climb = SIEGE.towerClimb;
    l.gap = SIEGE.towerGap;
  }
  u.node = -1;
  return IDLE;
}

/** Toward a tile over open ground. */
export function goTile(s: SimState, u: Unit, want: number): UnitInput {
  const t = tileAt(u.x, u.z);
  const n = t === want ? -1 : nextAt(tileField(s, want, t), t);
  return n < 0 ? towards(u, midX(want), midZ(want)) : towards(u, midX(n) + (n === want ? 0 : u.ox), midZ(n) + (n === want ? 0 : u.oz));
}

/** A raider on a ladder, the wall walk or a tower's stairs with nobody to fight: down into the town, or (going home) back the way he came. */
export function topBrain(s: SimState, u: Unit, raid: Raid | undefined): UnitInput {
  if (u.climbTo >= 0) return IDLE;
  if (raid?.leaving && u.up) {
    const l = s.ladders.find((o) => o.down === 0 && o.raising === 0 && isHigh(s, o.t));
    if (l) {
      if (nodeOf(s, u) !== l.t) return walkTop(s, u, l.t, midX(l.t), midZ(l.t));
      if (dist(u.x, u.z, midX(l.t), midZ(l.t)) > 0.4) return toward(u, midX(l.t), midZ(l.t));
      startClimb(s, u, l.g);
      return IDLE;
    }
  }
  return walkTop(s, u, -1, 0, 0);
}

// ---------- the engines ----------

/** What a siege engine does this tick. */
export function engineBrain(s: SimState, u: Unit): UnitInput {
  const raid = s.raids.find((r) => r.id === u.raid);
  if (raid?.alight.length && isAlight(raid, u)) return IDLE; // 31: burning
  if (u.timer > 0) {
    // Being built, as long as there's anyone to build it.
    if (raid && raid.men - raid.fled > 0 && --u.timer === 0) {
      u.hp += Math.round(SIEGE.hp[u.engine || 'ram'] * (1 - SIEGE.raw));
      emit(s, 'siege', `The besiegers have finished ${ENGINE_SAY[u.engine || 'ram']}.`, u);
    }
    return IDLE;
  }
  // 8c: the Hammer's engines roll with an ordinary band: a catapult stops where it has a mark.
  if (raid && !raid.siege && u.engine === 'catapult') return thrower(s, u, raid, SIEGE_SHOT.catapult) ? IDLE : rollOn(s, u, raid);
  if (!raid?.siege) return ramBrain(s, u);
  if (u.engine === 'trebuchet') return thrower(s, u, raid, SIEGE_SHOT.trebuchet), IDLE;
  if (raid.phase !== 'assault') return IDLE;
  if (u.engine === 'ram') return ramBrain(s, u);
  if (u.engine === 'tower') return towerBrain(s, u, raid);
  if (thrower(s, u, raid, SIEGE_SHOT.catapult)) return IDLE;
  return rollOn(s, u, raid);
}

/** A catapult rolls along the army's way in until something to break is in range; it never goes through a wall. */
function rollOn(s: SimState, u: Unit, raid: Raid): UnitInput {
  const t = tileAt(u.x, u.z);
  const f = raiderField(s, raid.target, t);
  const n = f ? nextAt(f, t) : -1;
  if (n < 0 || (s.grid[n] && !isOpenGate(buildingById(s, s.grid[n]!)))) return IDLE;
  return towards(u, midX(n), midZ(n));
}

/** A siege tower rolls to its stretch of wall and lets down its bridge. */
function towerBrain(s: SimState, u: Unit, raid: Raid): UnitInput {
  const c = raid.climbs.find((o) => o.tower === u.id);
  if (!c || c.t < 0) return IDLE;
  if (dist(u.x, u.z, midX(c.g), midZ(c.g)) > 0.25) return goTile(s, u, c.g);
  if (!ladderAt(s, c.t)) {
    s.ladders.push({ id: s.nextId++, raid: raid.id, t: c.t, g: c.g, tower: u.id, raising: 0, gap: 0, down: 0, shove: 0, falls: 0 });
    emit(s, 'siege', 'A siege tower is at the wall!', u);
  }
  return IDLE;
}

type Thrower = (typeof SIEGE_SHOT)['catapult' | 'trebuchet'];

/** Catapults and trebuchets: pick a mark, and throw when loaded. True while there's a mark in range. */
function thrower(s: SimState, u: Unit, raid: Raid, def: Thrower): boolean {
  let b = u.dest >= 0 ? buildingById(s, u.dest) : null;
  if (!b || !inRange(b, u, def)) {
    if (u.attackCd > 0 && u.dest < 0) return false;
    b = markFor(s, u, def, false);
    u.dest = b ? b.id : -1;
    if (!b) {
      u.attackCd = TICK_HZ; // looks again in a second
      return false;
    }
    u.attackCd = Math.max(u.attackCd, Math.round(def.reloadTicks / 2));
  }
  const c = buildingCentre(b);
  u.plant = tileAt(c.x, c.z);
  if (u.attackCd > 0) return true;
  u.node = u.node < 0 ? 1 : u.node + 1;
  // Every few stones, burning pitch over the wall instead.
  const lit = raid.siege >= SIEGE_SHOT.pitchYear && u.node % def.pitch === 0;
  const roof = lit ? markFor(s, u, def, true) : null;
  const at = roof ? buildingCentre(roof) : c;
  const spread = (): number => randRange(s, -def.spread, def.spread);
  const [x, z] = [at.x + spread(), at.z + spread()];
  u.plant = tileAt(at.x, at.z);
  s.shots.push({
    id: s.nextId++, kind: 'catapult', from: -1, x: u.x, y: def.height, z: u.z,
    vx: (x - u.x) / def.flight, vy: (ENGINE.catapult.gravity * def.flight) / 2 - def.height / def.flight, vz: (z - u.z) / def.flight,
    ttl: 2 * Math.ceil(def.flight * TICK_HZ), hit: [], lit: roof !== null, foe: u.engine === 'trebuchet' ? 'trebuchet' : 'catapult',
  });
  u.attackCd = def.reloadTicks;
  return true;
}

function inRange(b: Building, u: Unit, def: Thrower): boolean {
  const c = buildingCentre(b);
  const d = dist(c.x, c.z, u.x, u.z);
  return d <= def.range && d >= def.min;
}

/** The nearest wall, gate or tower in range, else any building; for pitch the nearest roof that burns. */
function markFor(s: SimState, u: Unit, def: Thrower, pitch: boolean): Building | null {
  let best: Building | null = null;
  let bd = Infinity;
  for (const b of s.buildings) {
    if (!inRange(b, u, def) || (pitch && (isDefence(b) || b.fire > 0 || b.work > 0 || burns(s, b) <= 0.3))) continue;
    const c = buildingCentre(b);
    const d = dist(c.x, c.z, u.x, u.z) + (!pitch && !isDefence(b) ? 1000 : 0);
    if (d < bd) (bd = d), (best = b);
  }
  return best;
}

/** One of their stones comes down at (b.x, b.z): on whatever stands there, the men beside it, and burning if it was lit. */
export function stoneLands(s: SimState, b: Shot): void {
  const def = b.foe === 'trebuchet' ? SIEGE_SHOT.trebuchet : SIEGE_SHOT.catapult;
  for (const u of s.units) {
    if (u.hp <= 0 || u.kind === 'raider' || u.kind === 'ram' || (u.kind === 'villager' && indoors(u))) continue;
    if ((u.x - b.x) ** 2 + (u.z - b.z) ** 2 > def.radius ** 2) continue;
    if (u.kind === 'villager') continue; // villagers dive for cover
    u.hp -= def.men;
  }
  if (b.lit) {
    s.pools.push({ x: b.x, z: b.z, until: s.tick + ENGINE.fire.pool * TICK_HZ, foe: true });
    s.fireRev++;
    setAlight(s, b.x, b.z, ENGINE.fire.heat);
  }
  for (const h of s.buildings.filter((o) => distToBuilding(o, b.x, b.z) < 0.4)) damageBuilding(s, h, b.lit ? def.wall / 3 : def.wall);
  s.bursts = [...s.bursts.filter((o) => s.tick - o.tick < TICK_HZ), { x: b.x, z: b.z, tick: s.tick }];
}
