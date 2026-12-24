// 7n: engines on towers. An engine tower is built empty; then a ballista or a catapult goes on it and fills
// its roof, and can be taken off again for the other. Two villagers work it: it's their job, they climb
// up by the tower's ladders when raiders come and stand in the roof's corners on the town side, and
// nothing is loaded, turned or loosed without both. Each shot is paid for out of the stores as it's loaded. A bolt flies straight and goes through a line of men; a stone goes high and hits everyone
// where it comes down. The engine is part of its tower and lost with it. Pure: no DOM, no clock, no trig.

import { topOf } from './grand.ts';
import { BUILDINGS, DT, ENGINE, GRID, REFUND, TICK_HZ, TILE, TOWER, WALK, type EngineKind, type Resource } from './config.ts';
import { isNight } from './clock.ts';
import { setAlight } from './fire.ts';
import { seatLevel } from './seat.ts';
import { buildingById, nextAt, tileField } from './field.ts';
import { buildingAt, buildingCentre, findBuilding, tileIndex, tileOfMetres } from './grid.ts';
import { canSee } from './lights.ts';
import { emit } from './state.ts';
import { ROOF } from './stairTower.ts';
import { behindSlot, laddersAt } from './stairs.ts';
import { stoneLands } from './siege.ts';
import { addToStores, takeRecipe } from './stores.ts';
import type { Building, Engine, General, Shot, SimState, Unit, UnitInput } from './types.ts';
import { towards } from './units.ts';
import { deckAt, engineTowerAt, goUp, nodeOf, offGround, onTop, standAt, walkTop, wayUp } from './walks.ts';

export const ENGINE_NAME: Record<EngineKind, string> = { ballista: 'A ballista', catapult: 'A catapult' };
/** What it throws, as the player reads it. */
const SHOT_NAME: Record<EngineKind, string> = { ballista: 'wood for bolts', catapult: 'stone to throw' };

// ---------- putting one up and taking it down ----------

export type EngineProblem = 'none' | 'site' | 'taken' | 'goods';
export const ENGINE_SAY: Record<EngineProblem, string> = {
  none: 'It goes on an engine tower: build one of those first.',
  site: "That tower isn't finished yet.",
  taken: 'That tower already carries an engine: take it down first.',
  goods: 'Not enough wood, stone or iron.',
};

/** Why an engine can't go on tile (x, y), or null. The ghost reads this too. */
export function engineProblem(s: SimState, kind: EngineKind, x: number, y: number): EngineProblem | null {
  const b = buildingAt(s, x, y);
  if (!b || b.kind !== 'enginetower') return 'none';
  if (b.work > 0) return 'site';
  if (b.engine) return 'taken';
  const c = ENGINE[kind].cost;
  return s.wood < c.wood || s.stone < c.stone || s.iron < c.iron ? 'goods' : null;
}

/** Put an engine on the tower at (x, y), or (kind null) take it off for half its cost. Returns the tower when something changed. */
export function setEngine(s: SimState, kind: EngineKind | null, x: number, y: number): Building | null {
  if (kind === null) {
    const b = buildingAt(s, x, y);
    if (!b?.engine) return null;
    refundEngine(s, b);
    b.engine = null;
    b.staff = BUILDINGS[b.kind].workers;
    b.note = '';
    return b;
  }
  const problem = engineProblem(s, kind, x, y);
  if (problem) {
    emit(s, 'denied', ENGINE_SAY[problem]);
    return null;
  }
  const b = buildingAt(s, x, y)!;
  takeRecipe(s, ENGINE[kind].cost);
  // It faces away from the town's middle until there's something to shoot at.
  const c = buildingCentre(b);
  const dx = c.x - (GRID * TILE) / 2;
  const dz = c.z - (GRID * TILE) / 2;
  const d = Math.sqrt(dx * dx + dz * dz) || 1;
  b.engine = { kind, ax: dx / d, az: dz / d, slope: 0, loaded: false, load: 0, release: 0, shot: -1, target: -1, tx: 0, tz: 0, vx: 0, vz: 0, lx: 0, lz: 0, lit: false };
  b.staff = ENGINE.crew;
  return b;
}

/** What one shot takes from the stores: 7r, burning ones a wood more. */
function ammoOf(e: Engine): Partial<Record<Resource, number>> {
  const plain: Partial<Record<Resource, number>> = ENGINE[e.kind].ammo;
  return e.lit ? { ...plain, wood: (plain.wood ?? 0) + ENGINE.fire.ammo.wood } : plain;
}

/** 7r: why the engine on (x, y) can't have burning shots, or null. */
export function engineFireProblem(s: SimState, x: number, y: number): 'none' | 'locked' | 'goods' | null {
  if (!buildingAt(s, x, y)?.engine) return 'none';
  if (s.territory && seatLevel(s) < 3) return 'locked';
  return (Object.entries(ENGINE.fire.cost) as [Resource, number][]).some(([r, n]) => s[r] < n) ? 'goods' : null;
}

/** 7r: the 'engineFire' command: burning bolts or pitch for one engine, paid once; off gives nothing back. */
export function setEngineFire(s: SimState, x: number, y: number, on: boolean): boolean {
  const e = buildingAt(s, x, y)?.engine;
  if (!e || e.lit === on) return false;
  if (on) {
    const why = engineFireProblem(s, x, y);
    if (why) {
      emit(s, 'denied', why === 'locked' ? 'Burning shots need a keep.' : 'Burning shots cost 20 wood, 5 iron and 10 gold.');
      return false;
    }
    takeRecipe(s, ENGINE.fire.cost);
  }
  e.lit = on;
  return true;
}

/** Half an engine's cost back (its tower pulled down, or the engine alone). */
export function refundEngine(s: SimState, b: Building): void {
  if (!b.engine) return;
  for (const [r, n] of Object.entries(ENGINE[b.engine.kind].cost) as [Resource, number][]) addToStores(s, r, Math.floor(n * REFUND));
}

/** Workers a building has room for: an engine's crew on a tower that carries one. */
export const roomFor = (b: Building): number => (b.engine ? ENGINE.crew : BUILDINGS[b.kind].workers);

// ---------- where it stands, and its crew ----------

/** The middle of its frame (metres) and the floor it stands on. */
export const engineSpot = (b: Building): { x: number; z: number; floor: number } => ({ ...buildingCentre(b), floor: ROOF });

/** The corner of the roof (a tile) the i-th of its crew keeps: at the head of a ladder each; with one ladder, the second beside the first. */
function crewTile(s: SimState, b: Building, i: number): number {
  const ladders = laddersAt(s, b.x, b.y);
  const [x, y] = behindSlot(ladders[i] ?? ladders[0] ?? 4);
  // On along the ladder's own side of the tower.
  const side = (ladders[0] ?? 4) >> 1;
  const [dx, dy] = i < ladders.length || !i ? [x, y] : side % 2 ? [x, 1 - y] : [1 - x, y];
  return tileIndex(b.x + dx, b.y + dy);
}
/** Where the i-th of its crew stands. */
export const crewSpot = (s: SimState, b: Building, i: number): [number, number] => standAt(s, crewTile(s, b, i));

/** How many of its crew stand at their places. */
export function crewUp(s: SimState, b: Building): number {
  let n = 0;
  for (let i = 0; i < Math.min(b.workers.length, ENGINE.crew); i++) {
    const u = s.units.find((o) => o.id === b.workers[i]);
    if (!u || u.hp <= 0 || !onTop(u) || engineTowerAt(s, nodeOf(s, u)) !== b) continue;
    const [x, z] = crewSpot(s, b, i);
    if ((u.x - x) ** 2 + (u.z - z) ** 2 < 0.5 * 0.5) n++;
  }
  return n;
}

/** A villager whose job is an engine, while raiders are about: up to it and at their place. Null: they live like the others. */
export function crewBrain(s: SimState, u: Unit, raidOn: boolean): UnitInput | null {
  const b = raidOn && u.job >= 0 ? findBuilding(s, u.job) : null;
  const i = b?.engine ? b.workers.indexOf(u.id) : -1;
  const node = i >= 0 ? crewTile(s, b!, i) : -1;
  const [x, z] = i >= 0 ? standAt(s, node) : [0, 0];
  const way = i >= 0 && !offGround(u) ? wayUp(s, node, u.x, u.z) : null;
  if (i < 0 || (!offGround(u) && !way)) {
    // No way up, or it's over: whatever comes next, they aren't at it any more.
    if (i >= 0) b!.note = 'No way up: leave open ground at its foot.';
    if (u.task === 'crew') u.task = 'idle';
    return null;
  }
  if (u.task !== 'crew') {
    u.task = 'crew';
    u.node = u.plant = u.dest = -1;
    u.timer = 0;
  }
  if (offGround(u)) return walkTop(s, u, node, x, z);
  const [fx, fz] = [((way!.foot % GRID) + 0.5) * TILE, (Math.floor(way!.foot / GRID) + 0.5) * TILE];
  const here = tileIndex(tileOfMetres(u.x), tileOfMetres(u.z));
  if ((u.x - fx) ** 2 + (u.z - fz) ** 2 < 0.8 * 0.8) return goUp(s, u, way!.high);
  const next = here === way!.foot ? -1 : nextAt(tileField(s, way!.foot, here), here);
  if (next < 0) return towards(u, fx, fz);
  return towards(u, ((next % GRID) + 0.5 + u.ox * 0.3) * TILE, (Math.floor(next / GRID) + 0.5 + u.oz * 0.3) * TILE);
}

// ---------- aiming ----------

/** How high something built on (x, z) stops a shot (0 on open ground, and over the tower `from` it was loosed on). */
function stopHeight(s: SimState, x: number, z: number, from: number): number {
  const id = s.grid[tileIndex(tileOfMetres(x), tileOfMetres(z))]!;
  const b = id && id !== from ? buildingById(s, id) : null;
  if (!b) return 0;
  const deck = deckAt(s, b.x, b.y);
  return deck >= 0 ? deck + WALK.parapet : topOf(b);
}

/** Nothing built between a ballista and its mark (every metre, past its own tower). */
function openLine(s: SimState, b: Building, x: number, y: number, z: number, tx: number, tz: number): boolean {
  const dx = tx - x;
  const dz = tz - z;
  const n = Math.ceil(Math.sqrt(dx * dx + dz * dz));
  for (let i = 1; i < n; i++) {
    const k = i / n;
    const [px, pz] = [x + dx * k, z + dz * k];
    if (y + (ENGINE.markHeight - y) * k < stopHeight(s, px, pz, b.id)) return false;
  }
  return true;
}

/**
 * The mark: for a ballista whoever has the most men in line with him (a ram counts as many), for a
 * catapult whoever has the most round him; the nearest of equals, then the lowest id.
 */
export function pickTarget(s: SimState, b: Building, e: Engine, x: number, y: number, z: number): Unit | null {
  const def = ENGINE[e.kind];
  const night = isNight(s.tick);
  const near: { u: Unit; d: number; score: number }[] = [];
  for (const u of s.units) {
    if ((u.kind !== 'raider' && u.kind !== 'ram') || u.hp <= 0) continue;
    const d = Math.sqrt((u.x - x) ** 2 + (u.z - z) ** 2);
    if (d > def.range || d < def.min || (u.camp >= 0 && d > TOWER.range)) continue;
    if (night && !canSee(s, x, z, u, true)) continue;
    near.push({ u, d, score: 0 });
  }
  for (const n of near) {
    const [dx, dz] = [(n.u.x - x) / n.d, (n.u.z - z) / n.d];
    for (const o of near) {
      const [ex, ez] = [o.u.x - n.u.x, o.u.z - n.u.z];
      const hit = e.kind === 'ballista' ? Math.abs(ex * dz - ez * dx) < ENGINE.ballista.width && Math.abs(ex * dx + ez * dz) < 5 : ex * ex + ez * ez < ENGINE.catapult.radius ** 2;
      if (hit) n.score += o.u.kind === 'ram' ? def.ramWorth : 1;
    }
  }
  near.sort((p, q) => q.score - p.score || p.d - q.d || p.u.id - q.u.id);
  if (e.kind === 'catapult') return near[0]?.u ?? null;
  for (const n of near.slice(0, 6)) if (openLine(s, b, x, y, z, n.u.x, n.u.z)) return n.u;
  return null;
}

/** Turn its aim toward the unit direction (wx, wz), a step a tick. True once it's there. */
function turnTo(e: Engine, wx: number, wz: number): boolean {
  const { cos, sin } = ENGINE[e.kind].turn;
  const dot = e.ax * wx + e.az * wz;
  if (dot >= cos) {
    e.ax = wx;
    e.az = wz;
    return true;
  }
  const k = e.ax * wz - e.az * wx >= 0 ? sin : -sin;
  const x = e.ax * cos - e.az * k;
  const z = e.az * cos + e.ax * k;
  const d = Math.sqrt(x * x + z * z);
  e.ax = x / d;
  e.az = z / d;
  return false;
}

/** Once a tick, after the units moved: every engine is loaded, turned and loosed by its crew. */
export function stepEngines(s: SimState): void {
  for (const b of s.buildings) {
    const e = b.engine;
    if (!e || b.work > 0) continue;
    const def = ENGINE[e.kind];
    const spot = engineSpot(b);
    const y = spot.floor + def.height;
    // The arm is already swinging: that one goes, crew or not.
    if (e.release > 0 && --e.release === 0) loose(s, b.id, e, spot.x, y, spot.z, s.general.engine === b.id);
    const byHand = s.general.engine === b.id; // 9: the general has it: he winds and aims it himself
    if (!byHand && crewUp(s, b) < ENGINE.crew) {
      e.target = -1;
      continue;
    }
    if (!e.loaded && e.release === 0) {
      if (e.load > 0) {
        if (--e.load === 0) e.loaded = true;
      } else if (takeRecipe(s, ammoOf(e))) {
        e.load = def.reloadTicks;
        b.note = '';
      } else if (!b.note) {
        b.note = `No ${SHOT_NAME[e.kind]}.`;
        emit(s, 'idle', `${ENGINE_NAME[e.kind]} stands idle: no ${SHOT_NAME[e.kind]}.`);
      }
    }
    if (byHand) {
      e.target = -1;
      continue;
    }
    if (e.release > 0) continue;
    let u = e.target >= 0 ? s.units.find((o) => o.id === e.target && o.hp > 0) ?? null : null;
    const last = e.target;
    if ((s.tick + b.id) % ENGINE.lookTicks === 0 || (last >= 0 && !u)) {
      u = pickTarget(s, b, e, spot.x, y, spot.z);
      e.target = u ? u.id : -1;
    }
    if (!u) continue;
    if (e.target !== last) {
      e.tx = u.x;
      e.tz = u.z;
      e.vx = e.vz = 0;
    }
    // How fast the mark is going, smoothed: bands shuffle from side to side.
    e.vx += ((u.x - e.tx) * TICK_HZ - e.vx) * 0.12;
    e.vz += ((u.z - e.tz) * TICK_HZ - e.vz) * 0.12;
    e.tx = u.x;
    e.tz = u.z;
    const away = Math.sqrt((u.x - spot.x) ** 2 + (u.z - spot.z) ** 2);
    const time = def.releaseTicks * DT + (e.kind === 'ballista' ? away / ENGINE.ballista.speed : ENGINE.catapult.flight);
    const dx = u.x + e.vx * time - spot.x;
    const dz = u.z + e.vz * time - spot.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d < def.min * 0.8) continue;
    if (e.kind === 'ballista') e.slope += ((ENGINE.markHeight - y) / d - e.slope) * 0.2;
    // While it's being wound its crew hold it still.
    if (e.load > 0) continue;
    if (!turnTo(e, dx / d, dz / d) || !e.loaded || d > def.range + 4) continue;
    if (e.kind === 'ballista') e.slope = (ENGINE.markHeight - y) / d;
    e.lx = spot.x + dx;
    e.lz = spot.z + dz;
    e.loaded = false;
    e.shot = s.tick;
    e.release = def.releaseTicks;
  }
}

/** The shot leaves the engine for the place it was aimed at. */
function loose(s: SimState, from: number, e: Engine, x: number, y: number, z: number, mine: boolean): void {
  const at = (px: number, py: number, pz: number, vx: number, vy: number, vz: number, ttl: number): void => {
    s.shots.push({ id: s.nextId++, kind: e.kind, from, x: px, y: py, z: pz, vx, vy, vz, ttl, hit: [], lit: e.lit, foe: '', ...(mine ? { mine } : {}) });
  };
  if (e.kind === 'ballista') {
    const { speed, muzzle } = ENGINE.ballista;
    const v = speed / Math.sqrt(1 + e.slope * e.slope);
    at(x + e.ax * muzzle, y + e.slope * muzzle, z + e.az * muzzle, e.ax * v, e.slope * v, e.az * v, 3 * TICK_HZ);
    return;
  }
  const { flight, gravity } = ENGINE.catapult;
  at(x, y, z, (e.lx - x) / flight, (gravity * flight) / 2 - y / flight, (e.lz - z) / flight, 2 * Math.ceil(flight * TICK_HZ));
}

// ---------- 9: the general at a ballista ----------

/** The finished ballista whose roof he stands on, or null. */
export function engineInReach(s: SimState, u: Unit): Building | null {
  const b = u.up && u.climbTo < 0 ? engineTowerAt(s, nodeOf(s, u)) : null;
  return b?.engine?.kind === 'ballista' && b.work <= 0 ? b : null;
}

/** The ballista he has in hand, while it's there. */
export function handEngine(s: SimState, g: General): Building | null {
  const b = buildingById(s, g.engine);
  return b?.engine?.kind === 'ballista' ? b : null;
}

/** He steps up behind it; its crew leave it to him. */
export function takeEngine(s: SimState, u: Unit, b: Building): void {
  const g = s.general;
  g.engine = b.id;
  g.swing = -1;
  g.blocking = false;
  g.draw = 0;
  b.engine!.target = -1;
  behind(u, b);
}

function behind(u: Unit, b: Building): void {
  const spot = engineSpot(b);
  u.x = spot.x - b.engine!.ax * ENGINE.hand.back;
  u.z = spot.z - b.engine!.az * ENGINE.hand.back;
}

/** One tick of it: it turns toward where he looks as fast as its crew could turn it, and looses along where it points. */
export function aimByHand(s: SimState, u: Unit, g: General, shoot: boolean): void {
  const b = handEngine(s, g)!;
  const e = b.engine!;
  const def = ENGINE.ballista;
  turnTo(e, g.fx, g.fz);
  const flat = Math.sqrt(Math.max(1e-6, 1 - g.fy * g.fy));
  e.slope += (Math.max(ENGINE.hand.down, Math.min(ENGINE.hand.up, g.fy / flat + ENGINE.hand.sight / ENGINE.hand.meet)) - e.slope) * 0.35;
  behind(u, b);
  if (!shoot || !e.loaded || e.release > 0) return;
  e.loaded = false;
  e.shot = s.tick;
  e.release = def.releaseTicks;
  g.swingTick = s.tick;
}

// ---------- in the air ----------

const foe = (u: Unit): boolean => u.hp > 0 && (u.kind === 'raider' || u.kind === 'ram');

/** Once a tick: shots fly and hit. */
export function stepShots(s: SimState): void {
  if (!s.shots.length) return;
  s.shots = s.shots.filter((b) => (b.kind === 'ballista' ? flyBolt(s, b) : flyStone(s, b)));
}

/** A bolt's straight flight this tick: everyone it touches on the way is hit once; a ram, a building or the ground stops it. */
function flyBolt(s: SimState, b: Shot): boolean {
  if (--b.ttl <= 0) return false;
  const def = ENGINE.ballista;
  // 9: aimed by hand it can be sent anywhere: past the crew's reach it drops.
  if (b.mine && (3 * TICK_HZ - b.ttl) * DT * def.speed > def.range + ENGINE.hand.true) b.vy -= ENGINE.hand.drop * DT;
  const [dx, dy, dz] = [b.vx * DT, b.vy * DT, b.vz * DT];
  const len2 = dx * dx + dz * dz || 1e-9;
  // Where on this tick's way it meets each of them, nearest first.
  const met: { u: Unit; k: number }[] = [];
  for (const u of s.units) {
    if (!foe(u) || b.hit.includes(u.id)) continue;
    const k = Math.max(0, Math.min(1, ((u.x - b.x) * dx + (u.z - b.z) * dz) / len2));
    const r = u.kind === 'ram' ? 1 : def.width;
    if ((b.x + dx * k - u.x) ** 2 + (b.z + dz * k - u.z) ** 2 <= r * r && b.y + dy * k <= 1.9) met.push({ u, k });
  }
  met.sort((p, q) => p.k - q.k || p.u.id - q.u.id);
  // Stone or timber in its way ends it there.
  let end = 1;
  for (let i = 1; i <= 3; i++) {
    const k = i / 3;
    const y = b.y + dy * k;
    if (y <= 0 || y < stopHeight(s, b.x + dx * k, b.z + dz * k, b.from)) {
      end = k;
      break;
    }
  }
  for (const m of met) {
    if (m.k > end) break;
    m.u.hp -= m.u.kind === 'ram' ? def.ramDamage * (b.lit ? ENGINE.fire.ram : 1) : def.damage;
    b.hit.push(m.u.id);
    if (b.mine) {
      s.general.hitTick = s.tick;
      if (m.u.hp <= 0) s.general.kills++;
    }
    if (m.u.kind === 'ram') return false;
  }
  if (end < 1 || b.y + dy <= 0) return false;
  b.x += dx;
  b.y += dy;
  b.z += dz;
  return b.x > 0 && b.z > 0 && b.x < GRID * TILE && b.z < GRID * TILE;
}

/** A stone's high flight; where it comes down everyone within the circle is hit. */
function flyStone(s: SimState, b: Shot): boolean {
  const def = ENGINE.catapult;
  b.x += b.vx * DT;
  b.z += b.vz * DT;
  // The exact parabola, whatever the tick.
  b.y += b.vy * DT - (def.gravity * DT * DT) / 2;
  b.vy -= def.gravity * DT;
  if (--b.ttl <= 0 || b.x <= 0 || b.z <= 0 || b.x >= GRID * TILE || b.z >= GRID * TILE) return false;
  if (b.vy > 0 || b.y > Math.max(0, stopHeight(s, b.x, b.z, b.from))) return true;
  if (b.foe) {
    stoneLands(s, b); // 8a
    return false;
  }
  for (const u of s.units) {
    if (!foe(u) || (u.x - b.x) ** 2 + (u.z - b.z) ** 2 > def.radius ** 2) continue;
    u.hp -= u.kind === 'ram' ? def.ramDamage : def.damage;
  }
  // 7r: pitch burns on where it lands, and sets what's there alight.
  if (b.lit) {
    s.pools.push({ x: b.x, z: b.z, until: s.tick + ENGINE.fire.pool * TICK_HZ, foe: false });
    s.fireRev++;
    setAlight(s, b.x, b.z, ENGINE.fire.heat);
  }
  s.bursts = [...s.bursts.filter((o) => s.tick - o.tick < TICK_HZ), { x: b.x, z: b.z, tick: s.tick }];
  return false;
}
