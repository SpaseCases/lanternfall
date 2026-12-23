// 7j, 7m: on the walls. A second floor over some tiles: a finished stone wall's walk, a small tower's
// floor, and a stair tower's room and roof. A stone wall has no way up of its own: men come onto it
// through a stair tower joined to it (they walk, src/sim/stairs.ts), or slower by a small stone tower's
// ladder. Up top a raider's sword can't reach them and an archer shoots a third further. A man whose
// floor is torn down falls and is hurt; men left on a wall with no way down let themselves down on the
// town side, slowly, and are hurt a little. 7n: an engine tower's roof is a floor of its own, joined to
// no walk: only its crew go up, by its ladders. Pure: no DOM, no clock.

import { ENGINE, GRID, TILE, WALK, type SquadType } from './config.ts';
import { buildingById } from './field.ts';
import { buildingAt, inGrid, keepOf, tileIndex, tileOfMetres } from './grid.ts';
import { FLOOR, ROOF } from './stairTower.ts';
import { behindSlot, laddersAt, openGround, planAt, planSlot, roofPostAt, settleInside, SLOT_TILE, stairRoute, towerOf, type Goal, type StairPlan } from './stairs.ts';
import { towerKindAt, type TowerKind } from './towerKind.ts';
import type { Building, SimState, Unit, UnitInput } from './types.ts';

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** Which tower stands at (x, y): a lone fire lookout, a log tower among palisades, a stone tower by stone. */
export function towerKind(s: SimState, x: number, y: number): TowerKind {
  return towerKindAt((a, b) => buildingAt(s, a, b), x, y).kind;
}

/** The floor's height on tile (x, y) of a wall or a small tower, or -1 (a stair tower has rooms, not one floor: stairs.ts). */
export function deckAt(s: SimState, x: number, y: number): number {
  const id = inGrid(x, y) ? s.grid[tileIndex(x, y)]! : 0;
  const b = id ? buildingById(s, id) : null;
  if (!b || b.work > 0 || b.hp <= 0) return -1;
  if (b.kind === 'tower') return WALK.deck[towerKind(s, x, y)];
  if (b.kind === 'wall' && b.grade === 1) return WALK.deck.wall;
  if (b.kind === 'enginetower') return ROOF;
  return -1;
}

export const deckOf = (s: SimState, t: number): number => deckAt(s, t % GRID, Math.floor(t / GRID));
export const isHigh = (s: SimState, t: number): boolean => deckOf(s, t) >= 0;

/** How far off a high tile a man may stand: the general walks the wall as it's drawn, which on a curve leaves its tiles. */
export const edgeOf = (u: Pick<Unit, 'kind'>): number => (u.kind === 'general' ? WALK.edgeGeneral : WALK.edge);

/** The high tile a man up top at (x, z) stands on: the tile under him, or the nearest high one within `edge`; -1 for none. */
export function deckTile(s: SimState, x: number, z: number, edge: number = WALK.edge): number {
  const tx = tileOfMetres(x);
  const ty = tileOfMetres(z);
  if (deckAt(s, tx, ty) >= 0) return tileIndex(tx, ty);
  let best = -1;
  let bd = Infinity;
  for (const [dx, dy] of N8) {
    const nx = tx + dx;
    const ny = ty + dy;
    if (!inGrid(nx, ny) || deckAt(s, nx, ny) < 0) continue;
    const ex = x < nx * TILE ? nx * TILE - x : x > (nx + 1) * TILE ? x - (nx + 1) * TILE : 0;
    const ez = z < ny * TILE ? ny * TILE - z : z > (ny + 1) * TILE ? z - (ny + 1) * TILE : 0;
    const reach = buildingAt(s, nx, ny)?.kind === 'wall' ? edge : Math.min(edge, WALK.edge);
    if (ex * ex + ez * ez <= reach * reach + 1e-9 && ex * ex + ez * ez < bd) {
      bd = ex * ex + ez * ez;
      best = tileIndex(nx, ny);
    }
  }
  return best;
}

/** The height of the floor up top at (x, z), or -1. */
export function deckUnder(s: SimState, x: number, z: number, edge: number = WALK.edge): number {
  const t = deckTile(s, x, z, edge);
  return t < 0 ? -1 : deckOf(s, t);
}

const tileMid = (t: number, z = false): number => ((z ? Math.floor(t / GRID) : t % GRID) + 0.5) * TILE;

/** 7n: the engine tower on tile t, or null. */
export function engineTowerAt(s: SimState, t: number): Building | null {
  const b = t >= 0 && s.grid[t] ? buildingById(s, s.grid[t]!) : null;
  return b?.kind === 'enginetower' ? b : null;
}
/** Where a man stands on tile t: its middle, or on an engine tower its corner of the roof, clear of the engine. */
export function standAt(s: SimState, t: number): [number, number] {
  const b = engineTowerAt(s, t);
  if (!b) return [tileMid(t), tileMid(t, true)];
  const out = (d: number): number => (d ? ENGINE.corner : -ENGINE.corner);
  return [(b.x + 1) * TILE + out((t % GRID) - b.x), (b.y + 1) * TILE + out(Math.floor(t / GRID) - b.y)];
}

/** How high a unit stands: its floor up top or in a stair tower, eased from one to the other while it climbs. */
export function heightOf(s: SimState, u: Unit): number {
  const from = u.tw >= 0 ? u.h : u.up ? Math.max(0, deckUnder(s, u.x, u.z, edgeOf(u))) : 0;
  if (u.climbTo < 0) return from;
  const to = Math.max(0, deckOf(s, u.climbTo));
  const left = Math.max(0, Math.min(1, u.climb / climbTicks(s, u)));
  // 8a: over a palisade: up its face and down behind it.
  const over = u.kind === 'raider' && from === 0 && to === 0 ? 4 * left * (1 - left) * WALK.deck.wall : 0;
  return from * left + to * (1 - left) + over;
}

/** Who may man a wall: every foot squad. Horsemen (7g) stay on the ground: a new squad type has to say here. */
const ON_FOOT: Record<SquadType, boolean> = { pike: true, knight: true, archer: true, cavalry: false };
export const mayGoUp = (type: SquadType): boolean => ON_FOOT[type];

function keepCentre(s: SimState): [number, number] {
  const k = keepOf(s);
  return k ? [k.x + 1.5, k.y + 1.5] : [GRID / 2, GRID / 2];
}

/** Is ground tile g on the town side of tile h? */
function townSide(s: SimState, h: number, g: number): boolean {
  const [kx, ky] = keepCentre(s);
  const d = (t: number): number => ((t % GRID) + 0.5 - kx) ** 2 + (Math.floor(t / GRID) + 0.5 - ky) ** 2;
  return d(g) < d(h);
}

const beside = (a: number, b: number): boolean => Math.abs((a % GRID) - (b % GRID)) + Math.abs(Math.floor(a / GRID) - Math.floor(b / GRID)) === 1;

/** A tower with no wall or gate round it is a lone lookout, climbed from any side. */
function alone(s: SimState, x: number, y: number): boolean {
  for (const [dx, dy] of N8) {
    const b = buildingAt(s, x + dx, y + dy);
    if (b && (b.kind === 'wall' || b.kind === 'gate')) return false;
  }
  return true;
}

/** Is ground tile g the foot of a ladder up small tower h: beside it, open, and on the town side (any side of a lone one)? */
export function isFoot(s: SimState, h: number, g: number): boolean {
  if (!beside(h, g) || !openGround(s, g % GRID, Math.floor(g / GRID))) return false;
  const [hx, hy] = [h % GRID, Math.floor(h / GRID)];
  if (buildingAt(s, hx, hy)?.kind !== 'tower' || deckAt(s, hx, hy) < 0) return false;
  return alone(s, hx, hy) || townSide(s, h, g);
}

// ---------- what's joined to what up top ----------

/** A place up top: a wall tile, a small tower, or a whole stair tower (by its first tile). */
export interface WalkNode {
  t: number;
  /** Joined places and what the way there costs (m). */
  links: { t: number; cost: number }[];
  /** Ground tiles it's entered from: a stair tower's door, a small tower's ladder; `cost` is what the climb is worth in metres of walking. */
  feet: { g: number; cost: number }[];
  /** A stair tower's building and plan. */
  tower: { b: Building; plan: StairPlan } | null;
  /** 7n: the engine tower whose roof it's a corner of, or -1. */
  engine: number;
}
interface Walks {
  rev: number;
  walkRev: number;
  nodes: Map<number, WalkNode>;
  towers: { b: Building; plan: StairPlan }[];
  /** Cost to a node, from every node joined to it; -1: to the ground; -2: to a place he can let himself down from. */
  to: Map<number, Map<number, { cost: number; next: number }>>;
}
const cache = new WeakMap<SimState, Walks>();

/** The town's walks, worked out again when a building comes, goes or is finished. */
export function walksOf(s: SimState): Walks {
  let w = cache.get(s);
  if (w && w.rev === s.gridRev && w.walkRev === s.walkRev) return w;
  w = { rev: s.gridRev, walkRev: s.walkRev, nodes: new Map(), towers: [], to: new Map() };
  cache.set(s, w);
  for (const b of s.buildings) {
    if (b.kind === 'stairtower') {
      if (b.work > 0 || b.hp <= 0) continue;
      const plan = planAt(s, b.x, b.y, b.turn);
      const tower = { b, plan };
      w.towers.push(tower);
      const t = tileIndex(b.x, b.y);
      w.nodes.set(t, { t, links: [], feet: plan.door >= 0 ? [{ g: plan.doorTile, cost: 6 }] : [], tower, engine: -1 });
    } else if (b.kind === 'enginetower') {
      if (b.work > 0 || b.hp <= 0) continue;
      const ladders = laddersAt(s, b.x, b.y);
      for (let k = 0; k < 4; k++) {
        const [dx, dy] = [k & 1, k >> 1];
        const t = tileIndex(b.x + dx, b.y + dy);
        const mine = ladders.filter((l) => behindSlot(l)[0] === dx && behindSlot(l)[1] === dy);
        w.nodes.set(t, { t, links: [], feet: mine.map((l) => ({ g: tileIndex(b.x + SLOT_TILE[l]![0], b.y + SLOT_TILE[l]![1]), cost: 4 })), tower: null, engine: b.id });
      }
    } else if (b.kind === 'wall' || b.kind === 'tower') {
      if (deckAt(s, b.x, b.y) < 0) continue;
      const t = tileIndex(b.x, b.y);
      const feet: WalkNode['feet'] = [];
      if (b.kind === 'tower') {
        const cost = towerKind(s, b.x, b.y) === 'stone' ? WALK.ladderFar : 4;
        for (const [dx, dy] of N4) if (inGrid(b.x + dx, b.y + dy) && isFoot(s, t, tileIndex(b.x + dx, b.y + dy))) feet.push({ g: tileIndex(b.x + dx, b.y + dy), cost });
      }
      w.nodes.set(t, { t, links: [], feet, tower: null, engine: -1 });
    }
  }
  for (const n of w.nodes.values()) {
    if (n.tower) {
      for (const j of n.tower.plan.walks) {
        const o = w.nodes.get(j.tile);
        if (!o) continue;
        n.links.push({ t: o.t, cost: 5 });
        o.links.push({ t: n.t, cost: 5 });
      }
      continue;
    }
    const x = n.t % GRID;
    const y = Math.floor(n.t / GRID);
    for (const [dx, dy] of N8) {
      const o = inGrid(x + dx, y + dy) ? w.nodes.get(tileIndex(x + dx, y + dy)) : undefined;
      if (!o || o.tower || o.engine !== n.engine) continue;
      if (n.engine >= 0) {
        // Round the edge from corner to corner, never across the middle; each to their own ladder if they can.
        if (!dx || !dy) n.links.push({ t: o.t, cost: 12 });
        continue;
      }
      const step = Math.abs(deckOf(s, o.t) - deckOf(s, n.t)) > 0.5 ? 12 : 0; // a ladder between a wall and a small tower
      n.links.push({ t: o.t, cost: TILE * (dx && dy ? 1.42 : 1) + step });
    }
  }
  return w;
}

const DOWN = -1;
const DROP = -2;

/** Is ground tile g one a stranded man can let himself down onto from node n? */
function dropFrom(s: SimState, n: WalkNode): number {
  const around: number[] = [];
  const x = n.t % GRID;
  const y = Math.floor(n.t / GRID);
  if (n.tower) for (const [dx, dy] of [[0, -1], [1, -1], [2, 0], [2, 1], [1, 2], [0, 2], [-1, 1], [-1, 0]] as const) around.push(inGrid(x + dx, y + dy) ? tileIndex(x + dx, y + dy) : -1);
  else for (const [dx, dy] of N4) around.push(inGrid(x + dx, y + dy) ? tileIndex(x + dx, y + dy) : -1);
  let best = -1;
  for (const g of around) {
    if (g < 0 || !openGround(s, g % GRID, Math.floor(g / GRID))) continue;
    if (townSide(s, n.t, g)) return g;
    if (n.tower) best = g;
  }
  return best;
}

/** From every joined node, the cost to `goal` (a node, DOWN or DROP) and the node to go to next. */
function costsTo(s: SimState, goal: number): Map<number, { cost: number; next: number }> {
  const w = walksOf(s);
  const known = w.to.get(goal);
  if (known) return known;
  const out = new Map<number, { cost: number; next: number }>();
  w.to.set(goal, out);
  const queue: number[] = [];
  const start = (t: number, cost: number): void => {
    out.set(t, { cost, next: t });
    queue.push(t);
  };
  if (goal >= 0) {
    if (w.nodes.has(goal)) start(goal, 0);
  } else {
    for (const n of w.nodes.values()) {
      if (goal === DOWN && n.feet.length) start(n.t, Math.min(...n.feet.map((f) => f.cost)));
      if (goal === DROP && dropFrom(s, n) >= 0) start(n.t, 0);
    }
  }
  for (let i = 0; i < queue.length; i++) {
    const t = queue[i]!;
    const c = out.get(t)!.cost;
    for (const l of w.nodes.get(t)!.links) {
      const o = out.get(l.t);
      if (o && o.cost <= c + l.cost + 1e-9) continue;
      out.set(l.t, { cost: c + l.cost, next: t });
      queue.push(l.t);
    }
  }
  return out;
}

/** The node a place up top belongs to: the wall tile or tower at (x, z), or -1. */
export function nodeAt(s: SimState, x: number, z: number): number {
  const b = buildingAt(s, tileOfMetres(x), tileOfMetres(z));
  if (b?.kind === 'stairtower') return towerOf(s, b.id) ? tileIndex(b.x, b.y) : -1;
  const t = tileIndex(tileOfMetres(x), tileOfMetres(z));
  return isHigh(s, t) ? t : -1;
}

/** The node a man stands on, or -1 on the ground. */
export function nodeOf(s: SimState, u: Unit): number {
  if (u.tw >= 0) {
    const b = towerOf(s, u.tw);
    return b ? tileIndex(b.x, b.y) : -1;
  }
  return u.up ? deckTile(s, u.x, u.z, edgeOf(u)) : -1;
}

/** The way up to node `goal` from the ground at (x, z): the ground tile to go to, and the tower it's the foot of. */
export function wayUp(s: SimState, goal: number, x: number, z: number): { high: number; foot: number } | null {
  let best: { high: number; foot: number } | null = null;
  let bd = Infinity;
  const costs = costsTo(s, goal);
  for (const [t, c] of costs) {
    for (const f of walksOf(s).nodes.get(t)!.feet) {
      const d = Math.sqrt((tileMid(f.g) - x) ** 2 + (tileMid(f.g, true) - z) ** 2) + f.cost + c.cost;
      if (d < bd - 1e-9) {
        bd = d;
        best = { high: t, foot: f.g };
      }
    }
  }
  return best;
}

/** Can a man on the ground get up to node t at all? */
export const reachable = (s: SimState, t: number): boolean => costsTo(s, DOWN).has(t);

/** Why a stone wall's tile can't be manned: its walk has no way up, or a stair tower on it has no use of its door, or isn't finished. */
export function whyNoWay(s: SimState, t: number): string {
  const joined = new Set(costsTo(s, t).keys());
  joined.add(t);
  const near = (b: Building): boolean => {
    for (let y = b.y - 1; y <= b.y + 2; y++) for (let x = b.x - 1; x <= b.x + 2; x++) if (joined.has(tileIndex(x, y))) return true;
    return false;
  };
  for (const b of s.buildings) {
    if (b.kind !== 'stairtower' || !(joined.has(tileIndex(b.x, b.y)) || near(b))) continue;
    if (b.work > 0) return "The stair tower on that wall isn't finished yet: nobody can get up.";
    if (planAt(s, b.x, b.y, b.turn).door < 0) return "The stair tower's door is built shut: clear the ground beside it.";
  }
  return 'There is no way up onto that wall: build a stair tower on it.';
}

// ---------- climbing ----------

/** Ticks a climb takes, by where it starts and ends: a small tower's ladder (slower on the stone one), or down a wall's bare face. */
export function climbTicks(s: SimState, u: Unit): number {
  const from = u.tw >= 0 ? -1 : u.up ? deckTile(s, u.x, u.z, edgeOf(u)) : -1;
  const kind = (t: number): TowerKind | null => (engineTowerAt(s, t) ? 'stone' : t >= 0 && buildingAt(s, t % GRID, Math.floor(t / GRID))?.kind === 'tower' ? towerKind(s, t % GRID, Math.floor(t / GRID)) : null);
  const a = kind(from);
  const b = u.climbTo >= 0 ? kind(u.climbTo) : null;
  if (!a && !b) return WALK.climbWall;
  return a === 'stone' || b === 'stone' ? WALK.climbStone : WALK.climbTower;
}

/** Start climbing to tile `to`: up a ladder, down one, across between a wall and a small tower, or down a wall's face. */
export function startClimb(s: SimState, u: Unit, to: number): void {
  u.climbTo = to;
  u.climb = climbTicks(s, u);
}

/** Is somebody else on the ladder of small tower t? Only one man at a time climbs the stone one. */
function ladderBusy(s: SimState, u: Unit, a: number, b: number): boolean {
  const stone = (t: number): boolean => !!engineTowerAt(s, t) || t >= 0 && buildingAt(s, t % GRID, Math.floor(t / GRID))?.kind === 'tower' && towerKind(s, t % GRID, Math.floor(t / GRID)) === 'stone';
  const t = stone(a) ? a : stone(b) ? b : -1;
  if (t < 0) return false;
  for (const o of s.units) if (o !== u && o.climbTo >= 0 && o.hp > 0 && (o.climbTo === t || (o.up && deckTile(s, o.x, o.z) === t))) return true;
  return false;
}

const IDLE: UnitInput = { mx: 0, mz: 0, attack: -1 };

/** Straight toward (x, z), easing in over the last 0.6 m. */
export function toward(u: Unit, x: number, z: number): UnitInput {
  const dx = x - u.x;
  const dz = z - u.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 0.12) return IDLE;
  const k = d < 0.6 ? d / 0.6 : 1;
  return { mx: (dx / d) * k, mz: (dz / d) * k, attack: -1 };
}

/** He steps from the ground at its foot into a stair tower, or onto a small tower's ladder. */
export function goUp(s: SimState, u: Unit, high: number): UnitInput {
  const n = walksOf(s).nodes.get(high);
  if (n?.tower) {
    u.tw = n.tower.b.id;
    u.h = 0;
    u.climb = 0;
  } else if (n && !ladderBusy(s, u, high, -1)) startClimb(s, u, high);
  return IDLE;
}

/**
 * One tick of a man up top or in a stair tower who isn't at the player's hands: along the walks and
 * through the towers to (x, z) on node `goal`, or (goal -1) down to the ground.
 */
export function walkTop(s: SimState, u: Unit, goal: number, x: number, z: number): UnitInput {
  if (u.climbTo >= 0) return IDLE;
  const w = walksOf(s);
  const here = nodeOf(s, u);
  const n = w.nodes.get(here);
  if (!n) return IDLE;
  let to = goal;
  let way = to === here ? null : costsTo(s, to).get(here);
  if (to >= 0 && to !== here && !way) way = costsTo(s, (to = DOWN)).get(here);
  if (!way && to === DOWN) way = costsTo(s, (to = DROP)).get(here);
  const drop = to === DROP && way?.next === here ? dropFrom(s, n) : -1;

  if (n.tower) {
    const { b, plan } = n.tower;
    if (drop >= 0) {
      startClimb(s, u, drop);
      return IDLE;
    }
    let port: Goal | null = null;
    if (to === here) port = { at: 'roof', post: roofPostAt(b, plan, x, z) };
    else if (way && way.next === here) port = plan.door >= 0 ? { at: 'door', slot: planSlot(plan.door, plan.turn), side: 0 } : null;
    else if (way) {
      const j = plan.walks.find((q) => q.tile === way.next);
      if (j) port = { at: 'walk', slot: planSlot(j.slot, plan.turn), side: j.side };
    }
    if (!port) return IDLE;
    const r = stairRoute(s, u, b, plan, port);
    if (r.arrived && port.at !== 'roof') {
      u.tw = -1;
      u.h = 0;
      u.up = port.at === 'walk';
      u.climb = 0;
    }
    return r.input;
  }
  if (to === here) return toward(u, x, z);
  if (!way) return IDLE;
  // To the middle of his own tile before he leaves it by a doorway, a ladder or the wall's face.
  const [mx, mz] = standAt(s, here);
  const atMid = (u.x - mx) ** 2 + (u.z - mz) ** 2 < 0.35 * 0.35;
  if (way.next === here) {
    const g = drop >= 0 ? drop : n.feet[0]!.g;
    if (!atMid) return toward(u, mx, mz);
    if (!ladderBusy(s, u, here, -1)) startClimb(s, u, g);
    return IDLE;
  }
  const next = w.nodes.get(way.next)!;
  if (next.tower) {
    if (!atMid) return toward(u, mx, mz);
    u.tw = next.tower.b.id;
    u.h = FLOOR;
    u.up = false;
    u.climb = 0;
    return IDLE;
  }
  if (Math.abs(deckOf(s, next.t) - deckOf(s, here)) > 0.5) {
    if (!atMid) return toward(u, mx, mz);
    if (!ladderBusy(s, u, here, next.t)) startClimb(s, u, next.t);
    return IDLE;
  }
  return way.next === goal ? toward(u, x, z) : toward(u, ...standAt(s, way.next));
}

/** The general, stranded on a wall with no way down, presses toward the town: the tile he can let himself down onto, or -1. */
export function strandedDrop(s: SimState, u: Unit, dx: number, dz: number): number {
  const here = nodeOf(s, u);
  const n = walksOf(s).nodes.get(here);
  if (!n || costsTo(s, DOWN).has(here)) return -1;
  if (n.tower) return dropFrom(s, n);
  const [ax, az] = [Math.abs(dx), Math.abs(dz)];
  // Square off the walk, so walking along a slanting wall never does it.
  if (Math.max(ax, az) < 0.9 * Math.sqrt(dx * dx + dz * dz)) return -1;
  const g = ax >= az ? here + Math.sign(dx) : here + Math.sign(dz) * GRID;
  return beside(here, g) && openGround(s, g % GRID, Math.floor(g / GRID)) && townSide(s, here, g) ? g : -1;
}

/** Once a tick, before the brains: climbs run down and finish; a man whose floor is gone falls. */
export function stepWalks(s: SimState): void {
  for (const u of s.units) {
    if (u.hp <= 0 || (!u.up && u.tw < 0 && u.climb === 0 && u.climbTo < 0)) continue;
    const fall = (h: number): void => {
      u.up = false;
      u.tw = -1;
      u.h = 0;
      u.climbTo = -1;
      u.climb = 0;
      if (h > 1) u.hp -= WALK.fall;
    };
    if (u.tw >= 0) {
      const b = towerOf(s, u.tw);
      if (!b) {
        fall(u.h);
        continue;
      }
      settleInside(u, b, walksOf(s).nodes.get(tileIndex(b.x, b.y))!.tower!.plan);
    }
    if (u.climb < 0) u.climb++; // settling after a climb
    const mine = u.tw >= 0 ? 0 : u.up ? deckTile(s, u.x, u.z, edgeOf(u)) : -1;
    if (u.up && mine < 0) {
      fall(WALK.deck.wall);
      continue;
    }
    if (u.climbTo < 0) continue;
    const goingHigh = isHigh(s, u.climbTo);
    // The tower he was climbing is gone: he's still at its foot.
    // (8a: a raider on a ladder goes over a palisade, or in where the wall was.)
    if (!goingHigh && !u.up && u.tw < 0 && u.kind !== 'raider') {
      fall(0);
      continue;
    }
    if (--u.climb > 0) continue;
    const bare = !goingHigh && (u.tw >= 0 || (buildingAt(s, mine % GRID, Math.floor(mine / GRID))?.kind !== 'tower' && !walksOf(s).nodes.get(mine)?.feet.some((f) => f.g === u.climbTo)));
    [u.x, u.z] = standAt(s, u.climbTo);
    u.up = goingHigh;
    u.tw = -1;
    u.h = 0;
    u.climbTo = -1;
    u.climb = -WALK.settle;
    // Down a bare wall's face, not a ladder: he lands hard.
    if (bare && !(u.kind === 'raider' && s.ladders.some((l) => l.t === mine))) u.hp -= WALK.dropHurt;
  }
}

/** Before the wall on tile t is taken away for a stair tower: the men on it step down on the town side, unhurt. */
export function clearWalk(s: SimState, t: number): void {
  for (const u of s.units) {
    if (!(u.up && deckTile(s, u.x, u.z, edgeOf(u)) === t) && u.climbTo !== t) continue;
    let g = -1;
    for (const [dx, dy] of N4) {
      const [x, y] = [(t % GRID) + dx, Math.floor(t / GRID) + dy];
      if (openGround(s, x, y) && (g < 0 || townSide(s, t, tileIndex(x, y)))) g = tileIndex(x, y);
    }
    if (g < 0) continue;
    u.x = tileMid(g);
    u.z = tileMid(g, true);
    u.up = false;
    u.climb = 0;
    u.climbTo = -1;
  }
}

/** Is a unit up top, on a ladder or in a stair tower: out of a raider's sword reach? */
export const offGround = (u: Unit): boolean => u.up || u.climbTo >= 0 || u.tw >= 0;

/** 8a: can these two reach each other with a blade: both on the ground, or both on a floor up top (not on a ladder or a tower's stairs)? */
export const sameFloor = (a: Unit, b: Unit): boolean => (offGround(a) ? a.up && b.up && a.climbTo < 0 && b.climbTo < 0 : !offGround(b));

/** On a floor he can shoot from: a wall's walk, a small tower, or a stair tower's roof (not on its stairs or in its rooms). */
export const onTop = (u: Unit): boolean => u.climbTo < 0 && (u.up || (u.tw >= 0 && u.h > ROOF - 0.1));

/** Is a man up top on a wall's own walk, not on a small tower's floor? */
export function onWall(s: SimState, u: Unit): boolean {
  const t = u.up ? deckTile(s, u.x, u.z, edgeOf(u)) : -1;
  return t >= 0 && buildingAt(s, t % GRID, Math.floor(t / GRID))?.kind === 'wall';
}

/** Building helper for tests and tools: a finished building's floor (or -1). */
export const deckOfBuilding = (s: SimState, b: Building): number => deckAt(s, b.x, b.y);
