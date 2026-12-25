// What the villagers are seen doing, render-only: the sim moves them at a trot from job to job
// (2.2 m/s, 3 and more on a road), and Case wants a town that walks. So the drawn villager
// follows the sim one's trail at a walk, taking in its stops: they go to a proper place at the
// tree, the field or the site, work there as long as the sim one did, and carry what it carried.
// Round trips they can't keep up with are left out where the trail crosses itself. With nothing
// to do they sit at the hearth, warm their hands, talk or stretch. When a raid sends the sim one
// to shelter they drop everything and run for it; some cower by the keep until it's too close.
// The sim is only read. No three here: the game (unitView.ts), the tests and the pictures
// without a browser (tools/villager-town.ts) all run this.

import { indoors } from '../sim/home.ts';
import { OPEN, doorOf, type DoorPlace } from './doors.ts';
import { atEngine } from './engineView.ts';
import { LOOSE_AT, type VillagerClip } from '../data/villagerClips.ts';
import { DECK_WAY } from './city/huts.ts';
import { BUILDINGS, GRID, HAUL_LOAD, TICK_HZ, TILE } from '../sim/config.ts';
import { hourOf, seasonOf } from '../sim/clock.ts';
import { bushAt } from '../sim/berries.ts';
import { gravesLeft, graveSpot, pitSpot } from '../sim/yards.ts';
import { isField } from '../sim/fields.ts';
import { choreAt, herdings } from '../sim/livestock.ts';
import { isPasture, pastureAt } from '../sim/pastures.ts';
import { landBlocked } from '../sim/field.ts';
import { buildingCentre, keepOf } from '../sim/grid.ts';
import { plantSpot, treePos } from '../sim/nodes.ts';
import { hash2 } from '../sim/rng.ts';
import { isRoad } from '../sim/roads.ts';
import type { Building, SimState, Unit } from '../sim/types.ts';
import { goodsOf, type Goods } from './haulModels.ts';
import { MODELS, modelOf } from './city/buildings.ts';
import { FORGE_MAN } from './city/forges.ts';
import { WEAVER_GAP, WEAVER_MAN } from './city/trading.ts';
import { dressed, personOf, stiffApron, type Person } from './villagerLooks.ts';
import { inHand } from '../sim/upgrades.ts';
import { tentPlace } from './siteTents.ts';

/** How fast they walk (m/s): at ease, at most when far behind, and how far behind (m) that takes. */
export const WALK = { ease: 1.55, most: 1.85, from: 15, over: 60 } as const;
/** How fast they run for shelter. */
const FLIGHT = { man: 4, woman: 3.6, old: 2.9, loaded: 3 } as const;
/** Raiders this near (m) send those cowering outside in. */
const TOO_CLOSE = 28;
/** Where the smith stands in the smithy, facing its back: the anvil is under the hammer from here (test/villagers.test.ts). */
export const SMITH = [-0.02, 0.41] as const;
/** 9i: what the workers of a building are seen doing beside it. (Those in the fields and woods, and at an anvil or a loom, have their own places: `spotFor`.) */
export const JOB_ACT: Partial<Record<Building['kind'], VillagerClip>> = {
  quarry: 'pick', mine: 'pick', smokehouse: 'dress', coop: 'feed', pigpen: 'feed',
  bakery: 'knead', windmill: 'tip', brewery: 'stir', coppersmith: 'beat', tavern: 'sweep',
};
/** 9i: crafts done out in front of the house, with a trough, a tub or a stump of their own to work at. */
const OUT_FRONT = new Set<Building['kind']>(['bakery', 'windmill', 'brewery', 'coppersmith', 'tavern']);
/** 9i: work that is done indoors: the priest at his prayers, the minter behind his bars. In at the model's own door. */
export const INDOOR_JOBS = new Set<Building['kind']>(['church', 'mint']);
/** Yards people work inside, and how thick their beaten floor is (m). */
const YARDS: Partial<Record<Building['kind'], number>> = { smithy: 0.04, smelter: 0.04, forge: 0.04 };
/** 9i: the weaver's open bay: a floor from here to the right-hand wall, back from its front edge (her model's own metres). */
const BAY = { floor: 0.27, left: -0.07, front: 0.32 } as const;
/**
 * Whether (x, z) is inside a finished yard: its corner and size (m), its floor's thickness, and how
 * far onto that floor (0 at the edge, 1 from 0.25 m in). A building stands level on its footing, so
 * on a slope its floor is above the grass and so are the feet on it.
 */
export function yardAt(s: SimState, x: number, z: number): { x: number; z: number; size: number; floor: number; on: number } | null {
  const id = s.grid[tileAt(x, z)];
  const b = id ? s.buildings.find((o) => o.id === id) : undefined, floor = b && b.work <= 0 ? (b.kind === 'weaver' ? BAY.floor : YARDS[b.kind]) : undefined;
  if (!b || floor === undefined) return null;
  const c = buildingCentre(b), size = BUILDINGS[b.kind].size * TILE;
  if (b.kind === 'weaver') {
    const th = (b.turn * Math.PI) / 2, dx = x - c.x, dz = z - c.z;
    const inX = dx * Math.cos(th) - dz * Math.sin(th) - BAY.left, inZ = BAY.front - dx * Math.sin(th) - dz * Math.cos(th);
    return { x: c.x - size / 2, z: c.z - size / 2, size, floor, on: Math.min(1, Math.max(0, Math.min(inX, inZ) / 0.25)) };
  }
  return { x: c.x - size / 2, z: c.z - size / 2, size, floor, on: Math.min(1, Math.max(0, (size / 2 - Math.max(Math.abs(x - c.x), Math.abs(z - c.z))) / 0.25)) };
}
/** Room (m) someone at rest keeps from the next one. */
const ELBOW = 1.15;
/** Villagers this near (m) the hearth go to it when idle. */
const HEARTH_REACH = 45;

type Load = 0 | 1 | 2;
type V2 = [number, number];
interface Stop { kind: 'fell' | 'plant' | 'job' | 'build' | 'repair' | 'swap' | 'lift' | 'grave' | 'shoot' | 'dress'; b: number; node: number; plant: number; sec: number; open: boolean; /** 7p, repair: which side the sim one came to it from; 9m, lift and grave: where he stood. */ from?: V2; /** 9m: what he turned to. */ to?: V2; /** 9d, shoot: the arrow is off; it has struck. */ off?: boolean; hit?: boolean }
/** A place on the sim villager's trail: how far along, what they carried from there, what they did there. */
interface Pt { x: number; z: number; s: number; load: Load; goods: Goods; stop: Stop | null }
/** `inside`: out of sight, indoors, while they work. */
interface Spot { inside?: true; x: number; z: number; face: number; way: V2[]; clip: (t: number) => VillagerClip }
interface Slot { x: number; z: number; face: number; kind: 'fire' | 'chat'; mate: number }

/** One villager as drawn. */
export interface Living {
  x: number;
  z: number;
  /** Which way they want to face (radians, 0 = +z). */
  face: number;
  /** Ground speed (m/s). */
  speed: number;
  /** Running for shelter. */
  scared: boolean;
  /** What they do, or null: walking or standing with their load. */
  act: VillagerClip | null;
  load: Load;
  goods: Goods;
  /** Indoors: asleep, or safe from a raid. */
  hidden: boolean;
  /** 9a: on a doorstep: the house, and how far up its step (0 to 1); null anywhere else. */
  step: { b: number; up: number } | null;
  /** Standing exactly where they are (at work, at rest): nothing pushes them. */
  fixed: boolean;
}
interface Folk extends Living {
  id: number;
  // The sim one.
  pts: Pt[];
  sx: number;
  sz: number;
  s: number;
  outX: number;
  outZ: number;
  simLoad: Load;
  simGoods: Goods;
  open: Stop | null;
  idle: number;
  fear: boolean;
  safe: boolean;
  /** 9a: off to bed or in it: whatever they were still at waits till morning. */
  bed: boolean;
  // The drawn one.
  /** enter, leave (9a): waiting at a house's door or going through it. */
  mode: 'trail' | 'goto' | 'work' | 'rest' | 'cower' | 'in' | 'enter' | 'leave';
  /** 9a: the building they're in or heading in to. */
  house: number;
  way: V2[];
  /** The next place on the trail. */
  i: number;
  stop: Stop | null;
  spot: Spot | null;
  /** Seconds at this, and how long it's for (rest, coming out). */
  t: number;
  until: number;
  slot: number;
  /** Seconds till the next look for a short cut. */
  look: number;
  turns: number;
  /** Seconds the sim one has been off again while this one rests. */
  called: number;
  /** Going round something in the way: on which side (1, -1), 0 when nothing is. */
  side: number;
  /** Nearest they've come to the place they're walking to, and seconds since that got any nearer. */
  best: number;
  jam: number;
  goal: number;
  /** 9d: he has been after a deer; the sim one is now. */
  hunter: boolean;
  stalks: boolean;
  /** 9a: on the way straight to a door or a wall to go in at (`way`), not on the trail. */
  asked: boolean;
  /** 9l: the building whose door that is. */
  door: number;
}

export interface Hearth { x: number; z: number }
export interface Life {
  /** Once a tick, before the sim steps. */
  tick(state: SimState): void;
  /** Once a frame: `dt` game seconds. */
  move(state: SimState, dt: number): void;
  at(id: number): Living | undefined;
  /** 9d: a hunter has yet to loose at this deer; he has yet to be done with it. */
  aims(deer: number): boolean;
  needs(deer: number): boolean;
  /** 9d: arrows hunters have just loosed: from where, at which deer. Whoever draws them empties it. */
  readonly shots: { x: number; z: number; deer: number }[];
  /** 9a: how far each house door stands open (0 to 1), by building; shut ones aren't listed. */
  readonly doors: ReadonlyMap<number, number>;
  /** The town's hearth, by the keep, once there's room for one. */
  hearth(): Hearth | null;
}

const loadOf = (carry: number): Load => (carry <= 0 ? 0 : carry < HAUL_LOAD ? 1 : 2);
/** What they carry or pull, and what's in it. 9m: a morgue's worker has his cart out while he sees to the dead. */
function loadNow(s: SimState, u: Unit, was: Goods): [Load, Goods] {
  if (SAD.has(u.task) || (s.dead.length && s.dead.some((d) => d.cart === u.id))) return [2, s.dead.some((d) => d.cart === u.id) ? 'dead' : 'bier'];
  return [loadOf(u.carry), u.carry > 0 ? goodsOf(u.carryRes) : was];
}
/** 9p-b: is a keeper at work on this pasture mowing it? As the sim picks its chores: once nobody's to be slaughtered or milked, there's hay to cut. */
function mows(s: SimState, tile: number): boolean {
  const p = pastureAt(s, tile), h = p && herdings(s).find((o) => o.p === p);
  return !!h && choreAt(s, h) === 'mow';
}
const SAD: ReadonlySet<Unit['task']> = new Set(['toDead', 'lift', 'bier', 'toGrave', 'dig']);
/** 9m: the body he bends to, or the grave he digs. */
function placeOf(s: SimState, u: Unit): V2 {
  const d = u.task === 'lift' ? s.dead.find((o) => o.id === u.dest) : undefined;
  if (d) return [d.x, d.z];
  const g = s.yards.find((o) => o.id === u.dest);
  if (!g) return [u.x, u.z + 1];
  const own = gravesLeft(g) > 0 && s.dead.some((o) => o.cart === u.id && !o.foe), p = own ? graveSpot(g, g.graves) : pitSpot(g);
  return [p.x, p.z];
}
const tileAt = (x: number, z: number): number => Math.min(GRID - 1, Math.max(0, Math.floor(z / TILE))) * GRID + Math.min(GRID - 1, Math.max(0, Math.floor(x / TILE)));

/** Room (m) a walker keeps between their middle and whatever they go round, and how far ahead they see it. */
const BERTH = 0.38;
const AHEAD = 2.2;
/** Seconds without getting nearer before they give up going round. */
const JAM = 4;
/** 9a: this near home (m) they go straight there. */
const NEAR_HOME = 28;
/** 9l: having walked to their door, this near (m) will do. */
const BESIDE = 3;

/**
 * `clear`: whether a circle is free of trees and yard props (the drawn ones, which the sim doesn't
 * know); `clearRev` goes up when those change; `solids`: those touching a box, flat [x, z, r, ...],
 * which they walk round; `lying` (9d): where a deer is drawn.
 */
export function createLife(clear: (x: number, z: number, r: number) => boolean = () => true, clearRev: () => number = () => 0, solids: (x0: number, z0: number, x1: number, z1: number) => readonly number[] = () => [], lying: (deer: number) => { x: number; z: number; yaw: number } | undefined = () => undefined): Life {
  const folk = new Map<number, Folk>();
  /** 9a: how far doors stand open, and for how long (s) somebody still wants each so. */
  const doors = new Map<number, number>();
  const knocks = new Map<number, number>();
  const shots: Life['shots'] = [];
  let world: SimState | null = null;
  let lastTick = -1;
  let rev = '';
  let byId = new Map<number, Building>();
  let hearth: Hearth | null = null;
  let slots: Slot[] = [];
  let taken: number[] = [];

  // ---- The town

  /** Whether a villager can walk over this tile: no building but a gate or a lamp post, no deep water. */
  const open = (s: SimState, t: number): boolean => {
    if (landBlocked(s)[t]) return false;
    const id = s.grid[t]!;
    if (!id) return true;
    const k = byId.get(id)?.kind;
    return k === 'gate' || k === 'lamp' || k === undefined;
  };
  const free = (s: SimState, x: number, z: number): boolean => open(s, tileAt(x, z));
  const syncTown = (s: SimState): void => {
    const now = `${s.gridRev}|${clearRev()}|${s.buildings.length}`;
    if (now === rev) return;
    rev = now;
    byId = new Map(s.buildings.map((b) => [b.id, b]));
    if (hearth && !hearthFits(s, hearth.x, hearth.z)) hearth = null;
    if (!hearth) placeHearth(s);
  };
  const hearthFits = (s: SimState, x: number, z: number): boolean => {
    for (const [dx, dz] of [[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6], [1.2, 1.2], [-1.2, 1.2], [1.2, -1.2], [-1.2, -1.2]] as const) {
      const t = tileAt(x + dx, z + dz);
      if (s.grid[t] || landBlocked(s)[t] || isRoad(s, t)) return false;
    }
    return clear(x, z, 1.7);
  };
  const placeHearth = (s: SimState): void => {
    const keep = keepOf(s);
    slots = [];
    taken = [];
    if (!keep) return;
    const c = buildingCentre(keep);
    const trees = s.nodes.filter((n) => n.left > 0).map((n) => (n.kind === 'tree' ? treePos(n) : { x: ((n.t % GRID) + 0.5) * TILE, z: (Math.floor(n.t / GRID) + 0.5) * TILE })).filter((p) => Math.hypot(p.x - c.x, p.z - c.z) < 24);
    let best = Infinity;
    for (let dz = -14; dz <= 14; dz++) {
      for (let dx = -14; dx <= 14; dx++) {
        const d = Math.hypot(dx, dz);
        if (d < 6 || d > 14) continue;
        const x = c.x + dx, z = c.z + dz;
        // Near, and rather in front of the keep than behind it.
        const cost = Math.abs(d - 8) - (dz / d) * 2.5 + hash2(s.seed + dx, dz + 77) * 0.5;
        if (cost >= best || !hearthFits(s, x, z) || trees.some((p) => Math.hypot(p.x - x, p.z - z) < 2.2)) continue;
        best = cost;
        hearth = { x, z };
      }
    }
    if (!hearth) return;
    const h = hearth;
    const add = (list: Slot[]): void => {
      if (list.every((o) => free(s, o.x, o.z) && !isRoad(s, tileAt(o.x, o.z)) && clear(o.x, o.z, 0.3) && !trees.some((p) => Math.hypot(p.x - o.x, p.z - o.z) < 0.7))) slots.push(...list);
    };
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.3;
      add([{ x: h.x + Math.sin(a) * 1.3, z: h.z + Math.cos(a) * 1.3, face: a + Math.PI, kind: 'fire', mate: -1 }]);
    }
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + 0.9, x = h.x + Math.sin(a) * 3.3, z = h.z + Math.cos(a) * 3.3, q = a + Math.PI / 2 + (hash2(k, s.seed) - 0.5);
      const n = slots.length, o = CHAT / 2;
      add([
        { x: x + Math.sin(q) * o, z: z + Math.cos(q) * o, face: q + Math.PI, kind: 'chat', mate: n + 1 },
        { x: x - Math.sin(q) * o, z: z - Math.cos(q) * o, face: q, kind: 'chat', mate: n },
      ]);
    }
    taken = slots.map(() => -1);
    for (const f of folk.values()) f.slot = -1;
  };

  // ---- The sim one's trail

  /** A place just outside whatever stands at (x, z). */
  const outside = (s: SimState, x: number, z: number): V2 => {
    if (free(s, x, z)) return [x, z];
    const t = tileAt(x, z), tx = t % GRID, tz = (t - tx) / GRID;
    let best: V2 = [x, z], bd = Infinity;
    for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
      const nx = tx + dx, nz = tz + dz;
      if (nx < 0 || nz < 0 || nx >= GRID || nz >= GRID || !open(s, nz * GRID + nx)) continue;
      const px = Math.min((nx + 1) * TILE - 0.4, Math.max(nx * TILE + 0.4, x)), pz = Math.min((nz + 1) * TILE - 0.4, Math.max(nz * TILE + 0.4, z));
      const d = Math.hypot(px - x, pz - z);
      if (d < bd) (bd = d), (best = [px, pz]);
    }
    return best;
  };
  const born = (s: SimState, u: Unit): Folk => {
    const [x, z] = outside(s, u.x, u.z);
    const [load, goods] = loadNow(s, u, goodsOf(u.carryRes));
    return {
      x, z, face: hash2(u.id, 31) * Math.PI * 2, speed: 0, scared: false, act: null, load, goods, hidden: indoors(u), fixed: false, step: null, house: indoors(u) ? u.dest : -1,
      id: u.id, pts: [], sx: u.x, sz: u.z, s: 0, outX: x, outZ: z, simLoad: load, simGoods: goods, open: null, idle: 0, fear: false, safe: indoors(u), bed: u.task === 'asleep',
      mode: indoors(u) ? 'in' : 'trail', way: [], i: 0, stop: null, spot: null, t: 0, until: 0, slot: -1, look: hash2(u.id, 5), turns: 0, called: 0, side: 0, best: Infinity, jam: 0, goal: NaN, hunter: false, stalks: false, asked: false, door: -1,
    };
  };
  const mark = (f: Folk, stop: Stop | null): void => {
    f.pts.push({ x: f.outX, z: f.outZ, s: f.s, load: f.simLoad, goods: f.simGoods, stop });
  };
  const follow = (s: SimState, u: Unit): void => {
    let f = folk.get(u.id);
    // 7n: up on a tower at an engine: drawn from the sim until they're down again, then afresh from there.
    if (atEngine(u)) return void (f && (leaveSlot(f), folk.delete(u.id)));
    if (f && (u.x - f.sx) ** 2 + (u.z - f.sz) ** 2 > 4) (leaveSlot(f), folk.delete(u.id), (f = undefined));
    if (!f) folk.set(u.id, (f = born(s, u)));
    f.sx = u.x;
    f.sz = u.z;
    const isIn = !free(s, u.x, u.z);
    if (!isIn) {
      const d = Math.hypot(u.x - f.outX, u.z - f.outZ);
      if (d > 0) (f.s += d), (f.outX = u.x), (f.outZ = u.z);
    }
    const last = f.pts[f.pts.length - 1];
    f.idle = u.task === 'idle' ? f.idle + 1 / TICK_HZ : 0;
    // 9m: a morgue's worker at a body or a grave, his cart behind him.
    const sad = u.task === 'lift' || u.task === 'dig';
    // 9d: a hunter's shot, and the dressing of what he shot.
    const deer = u.prey >= 0 ? s.deer.find((d) => d.id === u.prey) : undefined;
    f.stalks = !!deer;
    const working = sad || u.task === 'work' || u.task === 'build' || u.task === 'repair';
    if (working && deer) {
      f.hunter = true;
      const kind = deer.down > 0 ? 'dress' : 'shoot', o = f.open;
      if (o && o.kind === kind && o.node === deer.id) o.sec += 1 / TICK_HZ;
      else {
        if (o) o.open = false;
        f.open = { kind, b: -1, node: deer.id, plant: -1, sec: 0, open: true, from: [f.outX, f.outZ], to: [deer.x, deer.z] };
        mark(f, f.open);
      }
    } else if (working) {
      const mends = u.task === 'repair', b = sad ? -1 : u.task === 'build' || mends ? u.dest : u.node < 0 && u.plant < 0 ? u.job : -1, o = f.open;
      if (o && o.b === b && o.node === (sad ? u.dest : u.node) && o.plant === u.plant) o.sec += 1 / TICK_HZ;
      else {
        if (o) o.open = false;
        f.open = sad ? { kind: u.task === 'lift' ? 'lift' : 'grave', b, node: u.dest, plant: u.plant, sec: 0, open: true, from: [f.outX, f.outZ], to: placeOf(s, u) } : { kind: mends ? 'repair' : u.task === 'build' ? 'build' : u.node >= 0 ? 'fell' : u.plant >= 0 ? 'plant' : 'job', b, node: u.node, plant: u.plant, sec: 0, open: true, ...(mends ? { from: [f.outX, f.outZ] as V2 } : {}) };
        mark(f, f.open);
      }
    } else if (f.open) (f.open.open = false), (f.open = null);
    const [load, goods] = loadNow(s, u, f.simGoods);
    if (load !== f.simLoad || goods !== f.simGoods) {
      f.simLoad = load;
      f.simGoods = goods;
      // Taken from or put into a building: a moment at its wall.
      mark(f, isIn && !last?.stop ? { kind: 'swap', b: s.grid[tileAt(u.x, u.z)]!, node: -1, plant: -1, sec: 0.9, open: false } : null);
    } else if (!last || f.s - last.s > 0.35 || (f.idle > 0 && f.s > last.s)) mark(f, null);
    const fear = u.task === 'shelter' || u.task === 'sheltered';
    if (fear && !f.fear) fright(s, f);
    if (!fear && f.fear) relief(f);
    f.fear = fear;
    const safe = indoors(u);
    if (!safe && f.safe && f.mode === 'in' && !fear && u.task !== 'toBed') (f.t = 0), (f.until = Math.min(f.until, 0.8));
    f.safe = safe;
    if (safe) f.house = u.dest;
    const bed = u.task === 'toBed' || u.task === 'asleep';
    if (bed) f.house = u.dest;
    if (bed && !f.bed) f.called = 0;
    f.bed = bed;
  };

  // ---- Ways round things

  /** Whether a villager can walk straight from a to b. */
  const straight = (s: SimState, a: V2, b: V2, from: number, to: number): boolean => {
    const dx = b[0] - a[0], dz = b[1] - a[1], d = Math.hypot(dx, dz), n = Math.ceil(d / 0.5), px = (-dz / (d || 1)) * 0.35, pz = (dx / (d || 1)) * 0.35;
    for (let k = 1; k < n; k++) {
      const x = a[0] + (dx * k) / n, z = a[1] + (dz * k) / n;
      for (const o of [-1, 1]) {
        const t = tileAt(x + px * o, z + pz * o);
        if (t !== from && t !== to && !open(s, t)) return false;
      }
    }
    return true;
  };
  /** Whether nothing drawn (a cart, a woodpile, a tree) stands between a and b; the last bit at either end doesn't count. */
  const bare = (a: V2, b: V2): boolean => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let k = 0.6; k < d - 0.6; k += 0.4) if (!clear(a[0] + ((b[0] - a[0]) * k) / d, a[1] + ((b[1] - a[1]) * k) / d, 0.3)) return false;
    return true;
  };
  /** A way from a to b round the buildings and (9a) the things in the yards, or if there's none only round the buildings. */
  const route = (s: SimState, a: V2, b: V2): V2[] => routeBy(s, a, b, true) ?? routeBy(s, a, b, false) ?? [b];
  /** Tiles searched outward, then the corners pulled straight. Null: no way. */
  const routeBy = (s: SimState, a: V2, b: V2, round: boolean): V2[] | null => {
    const from = tileAt(...a), to = tileAt(...b);
    if (from === to || (straight(s, a, b, from, to) && (!round || bare(a, b)))) return [b];
    const fx = from % GRID, fz = (from - fx) / GRID, tx = to % GRID, tz = (to - tx) / GRID;
    const x0 = Math.max(0, Math.min(fx, tx) - 8), z0 = Math.max(0, Math.min(fz, tz) - 8), w = Math.min(GRID, Math.max(fx, tx) + 9) - x0, h = Math.min(GRID, Math.max(fz, tz) + 9) - z0;
    if (w * h > 6400) return null;
    const back = new Int32Array(w * h).fill(-1), start = (tz - z0) * w + tx - x0, goal = (fz - z0) * w + fx - x0;
    const queue = [start];
    back[start] = start;
    for (let q = 0; q < queue.length && back[goal]! < 0; q++) {
      const c = queue[q]!, cx = c % w, cz = (c - cx) / w;
      for (const [dx, dz] of NEXT) {
        const nx = cx + dx, nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
        const n = nz * w + nx;
        if (back[n]! >= 0) continue;
        const ok = (x: number, z: number): boolean => { const i = z * w + x; return i === goal || i === start || (open(s, (z + z0) * GRID + x + x0) && (!round || clear((x + x0 + 0.5) * TILE, (z + z0 + 0.5) * TILE, 0.3))); };
        if (!ok(nx, nz) || (dx && dz && (!ok(cx + dx, cz) || !ok(cx, cz + dz)))) continue;
        back[n] = c;
        queue.push(n);
      }
    }
    if (back[goal]! < 0) return null;
    const all: V2[] = [a];
    for (let c = goal; c !== start; c = back[c]!) if (c !== goal) all.push([(x0 + (c % w) + 0.5) * TILE, (z0 + Math.floor(c / w) + 0.5) * TILE]);
    all.push(b);
    const way: V2[] = [];
    for (let i = 0; i < all.length - 1; ) {
      let j = Math.min(all.length - 1, i + 24);
      while (j > i + 1 && !(straight(s, all[i]!, all[j]!, from, to) && (!round || bare(all[i]!, all[j]!)))) j--;
      way.push(all[j]!);
      i = j;
    }
    return way;
  };

  /**
   * The heading (unit) from (f.x, f.z) for a place `d` away along (hx, hz): straight there, or along
   * the edge of what stands in the way, on the side that's shorter, kept till they're past. Returns
   * null when the place itself is inside something they've come up to: this is as near as it gets.
   */
  const heading = (s: SimState, f: Folk, hx: number, hz: number, d: number): V2 | null => {
    const see = Math.min(d, AHEAD) + BERTH, wx = f.x + hx * d, wz = f.z + hz * d;
    const l = solids(f.x - see, f.z - see, f.x + see, f.z + see);
    if (!l.length) return (f.side = 0), [hx, hz];
    /** The first one on the way that way, as [middle x, z, room to keep]. */
    const hit = (x: number, z: number): [number, number, number] | null => {
      let first: [number, number, number] | null = null, fd = Infinity;
      for (let k = 0; k < l.length; k += 3) {
        const cx = l[k]! - f.x, cz = l[k + 1]! - f.z, along = cx * x + cz * z, far = Math.hypot(l[k]! - wx, l[k + 1]! - wz);
        // A place right by it (a tree to fell, a seat at the fire) is walked up to.
        const room = Math.min(l[k + 2]! + BERTH, far - 0.02), c = Math.hypot(cx, cz);
        if (room <= 0 || along <= 0 || along - room > Math.min(d, AHEAD) || c >= fd || Math.abs(cx * z - cz * x) >= room - 1e-3) continue;
        fd = c;
        first = [cx, cz, room];
      }
      return first;
    };
    for (let k = 0; k < l.length; k += 3) if (Math.hypot(l[k]! - wx, l[k + 1]! - wz) < l[k + 2]! + 0.12 && Math.hypot(l[k]! - f.x, l[k + 1]! - f.z) < l[k + 2]! + BERTH + 0.06) return null;
    let c = hit(hx, hz);
    if (!c) return (f.side = 0), [hx, hz];
    const was = f.side || (c[0] * hz - c[1] * hx > 0 ? 1 : -1);
    for (const side of [was, -was]) {
      let x = hx, z = hz, n = 0;
      // Turned along the edge of the first, then of whatever that runs into.
      for (let o: [number, number, number] | null = c; o && n < 6; o = hit(x, z), n++) {
        const far = Math.hypot(o[0], o[1]) || 1e-6, turn = far <= o[2] ? Math.PI / 2 + Math.min(0.5, (o[2] - far) * 3) : Math.asin(o[2] / far), a = Math.atan2(o[0], o[1]) + side * (turn + 0.01);
        x = Math.sin(a);
        z = Math.cos(a);
      }
      if (n < 6 && free(s, f.x + x * 0.45, f.z + z * 0.45)) return (f.side = side), [x, z];
    }
    return [hx, hz];
  };

  // ---- Places to work

  const spotFor = (s: SimState, f: Folk, o: Stop): Spot | null => {
    const from: V2 = [f.x, f.z];
    if (o.kind === 'dress') {
      // Down on a knee at the deer's side, whichever is nearer.
      const d = lying(o.node), [px, pz] = d ? [d.x, d.z] : o.to!;
      let a = Math.atan2(f.x - px, f.z - pz);
      if (d) a = d.yaw + (Math.sin(a - d.yaw) >= 0 ? 1 : -1) * (Math.PI / 2);
      const x = px + Math.sin(a) * 0.82, z = pz + Math.cos(a) * 0.82;
      return { x, z, face: a + Math.PI, way: route(s, from, [x, z]), clip: () => 'dress' };
    }
    if (o.kind === 'shoot') {
      const [x, z] = o.from!, d = lying(o.node), [px, pz] = d ? [d.x, d.z] : o.to!;
      return { x, z, face: Math.atan2(px - x, pz - z), way: route(s, from, [x, z]), clip: () => 'shoot' };
    }
    if (o.from && o.to) {
      const [x, z] = o.from;
      return { x, z, face: Math.atan2(o.to[0] - x, o.to[1] - z), way: route(s, from, [x, z]), clip: o.kind === 'lift' ? () => 'interact' : () => 'dig' };
    }
    if (o.kind === 'fell' || o.kind === 'plant') {
      const n = o.kind === 'fell' ? s.nodes[o.node] : undefined;
      if (o.kind === 'fell' && (!n || n.kind !== 'tree' || (n.left <= 0 && !o.open))) return null;
      const p = n ? treePos(n) : plantSpot(o.plant), size = personOf(f.id).size;
      const reach = n ? 1.15 * size : bushAt(s, o.plant) ? 0.95 : 0.66 * size;
      let a = Math.atan2(f.x - p.x, f.z - p.z);
      // Round the trunk to where nothing is in the way.
      for (let k = 1; k < 9 && !(free(s, p.x + Math.sin(a) * reach, p.z + Math.cos(a) * reach) && (!n || clear(p.x + Math.sin(a) * reach, p.z + Math.cos(a) * reach, 0.25))); k++) a += (k % 2 ? 1 : -1) * k * 0.6;
      const x = p.x + Math.sin(a) * reach, z = p.z + Math.cos(a) * reach, mowing = !n && mows(s, o.plant);
      return { x, z, face: a + Math.PI, way: route(s, from, [x, z]), clip: n ? () => 'chop' : bushAt(s, o.plant) ? () => 'gather' : isPasture(s, o.plant) ? () => (mowing ? 'reap' : 'feed') : isField(s, o.plant) ? () => (seasonOf(s.tick) === 'autumn' ? 'reap' : 'hoe') : (t) => (t < o.sec * 0.45 ? 'dig' : 'interact') };
    }
    const b = byId.get(o.b);
    if (!b || (o.kind === 'build' ? !inHand(b) : b.work > 0)) return null;
    const c = buildingCentre(b), th = (b.turn * Math.PI) / 2, cs = Math.cos(th), sn = Math.sin(th);
    const out = (x: number, z: number): V2 => [c.x + x * cs + z * sn, c.z - x * sn + z * cs];
    const k = Math.max(0, b.workers.indexOf(f.id)), r = hash2(f.id, 91), half = (BUILDINGS[b.kind].size * TILE) / 2;
    /** Inside its fence or yard: by its gate, then these places, the last one where they work. */
    const inside = (door: V2, path: V2[], face: number, clip: Spot['clip']): Spot => {
      const p = path.map((q) => out(...q)), at = p[p.length - 1]!;
      return { x: at[0], z: at[1], face: face + th, way: [...route(s, from, out(...door)), ...p], clip };
    };
    if (o.kind === 'job') {
      if (b.kind === 'smithy') return inside([-0.3, 2.5], [[-0.2, 1.6], [0.1, 0.8], [...SMITH]], Math.PI, () => 'smith');
      if (b.kind === 'weaver') return inside([WEAVER_GAP, 2.5], [[WEAVER_GAP, 1.0], [WEAVER_MAN[0], 0.5], [...WEAVER_MAN]], Math.PI, () => 'weave'); // 9f; 9i: between the cloth and the vats, up to the loom
      if (b.kind === 'forge') return inside([FORGE_MAN[0], 2.5], [[FORGE_MAN[0], 1.6], [...FORGE_MAN]], Math.PI, () => 'smith');
      if (b.kind === 'fisher') return inside([DECK_WAY[0][0], DECK_WAY[0][1]], DECK_WAY.slice(1).map((q): V2 => [q[0], q[1]]), Math.PI, () => 'angle');
      if (b.kind === 'smelter') return inside([0.12, 2.5], [[0.12, 1.55]], Math.PI / 2, () => 'dig');
      if (INDOOR_JOBS.has(b.kind)) {
        const d = MODELS[modelOf(b)].parts.find((p) => p.door)!;
        return { ...inside([d.x, half + 0.5], [[d.x, d.z + 0.35]], Math.PI, () => 'hold'), inside: true };
      }
    }
    if (o.kind === 'repair') return mendSpot(s, f, o, b);
    // Round a site, a quarry or a mine: at its edge where they came from, side by side, facing in.
    // 9i: a craft goes on in front of the house if there's room, a step further out for what stands before them.
    const front = o.kind === 'job' && OUT_FRONT.has(b.kind), off = half + (o.kind === 'build' ? 0.35 : front ? 1.15 : 0.75);
    const dx = f.x - c.x, dz = f.z - c.z;
    const crowd = o.kind === 'build' ? Math.floor(r * 8) : k;
    for (let q = 0; q < 8; q++) {
      const g = crowd + q;
      let nx = 0, nz = 0;
      if (front) (nx = Math.round(sn)), (nz = Math.round(cs)); else if (Math.abs(dx) > Math.abs(dz)) nx = Math.sign(dx); else nz = Math.sign(dz) || 1;
      if (o.kind === 'build' || q > 2) for (let e = Math.floor(g / 2) % 4; e > 0; e--) [nx, nz] = [-nz, nx];
      const along = ((g % 3) - 1) * Math.min(1.3, half - 0.5);
      const x = c.x + nx * off + nz * along, z = c.z + nz * off - nx * along;
      if (!free(s, x, z) || !clear(x, z, 0.25) || (front && !clear(x - nx * 0.7, z - nz * 0.7, 0.3))) continue;
      if ([...folk.values()].some((v) => v !== f && v.spot && Math.hypot(v.spot.x - x, v.spot.z - z) < 0.8)) continue;
      const total = b.work;
      // The footing is dug along its edge, by the one at the end of the row: the spade clear of the footing, the heap on the outside, nobody ahead.
      const digs = o.kind === 'build' && g % 3 === 0 && free(s, x - nz * 0.95, z + nx * 0.95);
      const digging = (): boolean => digs && b.work > total * 0.75;
      return { x, z, get face() { return Math.atan2(-nx, -nz) + (digging() ? Math.PI / 2 : 0); }, way: route(s, from, [x, z]), clip: o.kind === 'job' ? () => JOB_ACT[b.kind] ?? 'stretch' : () => (digging() ? 'dig' : 'hammer') };
    }
    return null;
  };

  /** 7p: where a builder mends a building: beside it, on the side the sim one came from (never the far side of a wall). */
  const mendSpot = (s: SimState, f: Folk, o: Stop, b: Building): Spot | null => {
    const c = buildingCentre(b), size = BUILDINGS[b.kind].size * TILE, off = size / 2 + (size > TILE ? 0.3 : 0.06), [fx, fz] = o.from ?? [f.x, f.z];
    let best: Spot | null = null, bd = size / 2 + 2.2;
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) for (const k of [0, -0.6, 0.6]) {
      const x = c.x + nx * off + nz * k * (size / 2), z = c.z + nz * off - nx * k * (size / 2), d = Math.hypot(x - fx, z - fz);
      if (d >= bd || !free(s, x, z) || !clear(x, z, 0.25)) continue;
      if ([...folk.values()].some((v) => v !== f && v.spot && Math.hypot(v.spot.x - x, v.spot.z - z) < 0.8)) continue;
      (bd = d), (best = { x, z, face: Math.atan2(-nx, -nz), way: [], clip: () => 'hammer' });
    }
    if (best) best.way = route(s, [f.x, f.z], [best.x, best.z]);
    return best;
  };

  // ---- The drawn one

  /** 9d: whether a hunter still has something of this sort to do with a deer. */
  const due = (deer: number, is: (o: Stop) => boolean): boolean => {
    const mine = (o: Stop | null): boolean => !!o && (o.kind === 'shoot' || o.kind === 'dress') && o.node === deer && is(o);
    for (const f of folk.values()) if (f.hunter && (mine(f.stop) || f.pts.some((p, i) => i >= f.i && mine(p.stop)))) return true;
    return false;
  };
  const leaveSlot = (f: Folk): void => {
    if (f.slot >= 0 && taken[f.slot] === f.id) taken[f.slot] = -1;
    f.slot = -1;
  };
  /** Back the way they came in, if they stand inside a fence or a yard. */
  const wayOut = (f: Folk): V2[] => (f.spot ? f.spot.way.slice(-4, -1).reverse() : []);
  /** Back onto the trail, at the place ahead that's nearest (before the next stop, with the same load). */
  const rejoin = (s: SimState, f: Folk): void => {
    if (f.mode === 'work' && f.spot?.inside) {
      f.hidden = false; // 9i: out at the door again
      if (f.stop) knocks.set(f.stop.b, 0.9);
    }
    const out = f.mode === 'work' || f.mode === 'goto' ? (f.mode === 'work' && f.spot && f.spot.way.length > 1 ? wayOut(f) : []) : [];
    const from: V2 = out[out.length - 1] ?? [f.x, f.z];
    let best = f.i, bd = Infinity;
    for (let j = f.i; j < f.pts.length; j++) {
      const p = f.pts[j]!;
      if (!f.fear && !f.bed && p.load !== f.load) break;
      const d = Math.hypot(p.x - from[0], p.z - from[1]);
      if (d <= bd) (bd = d), (best = j);
      if (p.stop && p.stop.kind !== 'swap' && !f.fear) break;
    }
    f.i = best;
    const p = f.pts[best];
    f.way = p ? [...out, ...route(s, from, [p.x, p.z])] : out;
    f.mode = 'trail';
    f.asked = false;
    f.act = null;
    f.fixed = false;
    f.stop = null;
    f.spot = null;
    leaveSlot(f);
  };
  function fright(s: SimState, f: Folk): void {
    if (f.mode === 'in' || f.mode === 'enter' || f.mode === 'leave') return;
    f.fear = true;
    f.look = 0;
    rejoin(s, f);
  }
  function relief(f: Folk): void {
    if (f.mode !== 'in' && f.mode !== 'cower') return;
    // Out again one by one.
    f.t = 0;
    f.until = hash2(f.id, f.turns++) * 5;
  }
  /** Takes up the stop at place j of the trail, if there's still something to do there. */
  const begin = (s: SimState, f: Folk, j: number): boolean => {
    const o = f.pts[j]!.stop!;
    f.i = j + 1;
    const spot = spotFor(s, f, o);
    if (!spot) return false;
    f.stop = o;
    f.spot = spot;
    f.way = spot.way.slice();
    f.mode = 'goto';
    f.t = 0;
    return true;
  };
  const rest = (s: SimState, f: Folk): void => {
    const r = hash2(f.id * 7 + 3, f.turns++), r2 = hash2(f.id * 11 + 5, f.turns);
    const hour = hourOf(s.tick), cold = seasonOf(s.tick) === 'winter' || hour > 18.5 || hour < 7;
    leaveSlot(f);
    f.mode = 'rest';
    f.stop = null;
    f.spot = null;
    f.way = [];
    f.t = 0;
    f.called = 0;
    const near = hearth && Math.hypot(hearth.x - f.x, hearth.z - f.z) < HEARTH_REACH && f.load === 0;
    if (near && r < 0.85) {
      let best = -1, bw = 0;
      slots.forEach((o, k) => {
        if (taken[k]! >= 0) return;
        const w = (o.kind === 'fire' ? (cold ? 2.2 : 1) : taken[o.mate]! >= 0 ? 4 : 0.55) * (0.4 + hash2(f.id + k * 13, f.turns));
        if (w > bw) (bw = w), (best = k);
      });
      if (best >= 0) {
        const o = slots[best]!;
        taken[best] = f.id;
        f.slot = best;
        f.way = route(s, [f.x, f.z], [o.x, o.z]);
        f.until = (o.kind === 'fire' ? 25 : 18) + r2 * 25;
        return;
      }
    }
    f.until = 6 + r2 * 12;
    // Not on top of anyone who stands, sits or is about to there: a step or two aside.
    const others = [...folk.values()].filter((v) => v !== f && !v.hidden && Math.abs(v.x - f.x) < 9 && Math.abs(v.z - f.z) < 9 && (v.mode === 'rest' || v.mode === 'work' || v.mode === 'goto' || v.idle > 0.5));
    const open = (x: number, z: number): boolean => others.every((v) => { const [vx, vz] = v.way[v.way.length - 1] ?? [v.x, v.z]; return Math.hypot(vx - x, vz - z) > ELBOW; }) && slots.every((o) => Math.hypot(o.x - x, o.z - z) > ELBOW);
    if (open(f.x, f.z)) return;
    for (let k = 0; k < 40; k++) {
      const a = r2 * 6.28 + k * 2.4, d = ELBOW + 0.08 * k, x = f.x + Math.sin(a) * d, z = f.z + Math.cos(a) * d;
      if (!free(s, x, z) || !clear(x, z, 0.3) || !open(x, z)) continue;
      f.way = route(s, [f.x, f.z], [x, z]);
      return;
    }
  };
  /** What someone at rest is doing now. */
  const resting = (f: Folk): VillagerClip | null => {
    const r = hash2(f.id * 5 + 1, f.turns);
    const o = f.slot < 0 ? undefined : slots[f.slot];
    if (f.load) return null;
    if (o?.kind === 'fire') return r < 0.55 ? 'sit' : 'warm';
    if (o) {
      const m = folk.get(taken[o.mate]!);
      return m && m.mode === 'rest' && !m.way.length ? 'chat' : f.t > 5 && r < 0.4 ? 'stretch' : null;
    }
    return r < 0.35 ? 'stretch' : r < 0.6 ? 'sit' : null;
  };
  const raiderNear = (s: SimState, x: number, z: number, r: number): boolean => s.units.some((u) => (u.kind === 'raider' || u.kind === 'ram') && u.camp < 0 && u.hp > 0 && Math.abs(u.x - x) < r && Math.abs(u.z - z) < r && Math.hypot(u.x - x, u.z - z) < r);

  /** The latest place ahead that's here too, with the same load: what lies between is a round trip to leave out. */
  const shortCut = (s: SimState, f: Folk, behind: number): void => {
    const here = f.pts[f.i];
    if (!here) return;
    // The further behind, the wider they look (and the way there goes round what's between).
    const r = f.fear ? 2.5 : behind > 80 ? 6 : behind > 30 ? 3 : 1;
    for (let j = f.pts.length - 1; j > f.i; j--) {
      const p = f.pts[j]!;
      if (p.s < here.s + (f.fear ? 1 : 4)) return;
      if ((f.fear || f.bed || p.load === f.load) && Math.abs(p.x - f.x) < r && Math.hypot(p.x - f.x, p.z - f.z) < r) {
        f.i = j;
        if (r > 1) f.way = route(s, [f.x, f.z], [p.x, p.z]);
        return;
      }
    }
  };
  /** Who each villager is, worked out once (13: it was made anew for everyone, every frame). */
  const faces = new Map<number, Person>();
  const speedOf = (f: Folk): number => {
    let who = faces.get(f.id);
    if (!who) faces.set(f.id, (who = personOf(f.id)));
    const own = 0.94 + hash2(f.id, 17) * 0.12;
    if (f.fear) return Math.min(f.load ? FLIGHT.loaded : 9, who.old ? FLIGHT.old : who.woman ? FLIGHT.woman : FLIGHT.man) * own;
    const behind = f.s - (f.pts[f.i]?.s ?? f.s);
    // 9d: a hunter keeps up with the sim one, or he'd loose at a herd long gone.
    if (f.stalks || (f.hunter && !f.load && behind > 1)) return Math.min(3, 2.1 + behind * 0.08);
    // 9l: bedtime and well behind the rules' one, or he's in bed already: they step out.
    if (f.bed && (f.safe || behind > WALK.from)) return 2.05 * own;
    const most = WALK.ease + (WALK.most - WALK.ease) * Math.min(1, Math.max(0, (behind - WALK.from) / WALK.over));
    return most * own * (who.old ? 0.88 : 1) * (f.load === 2 ? 0.95 : 1);
  };

  const live = (s: SimState, f: Folk, dt: number): void => {
    f.t += dt;
    f.scared = f.fear;
    if (f.mode === 'enter' || f.mode === 'leave') return doorway(s, f, dt);
    if (f.mode === 'in' || f.mode === 'cower') {
      if (f.fear) {
        if (f.mode === 'cower' && !f.way.length) {
          f.act = 'cower';
          f.fixed = true;
          f.speed = 0;
          f.look -= dt;
          if (f.look > 0) return;
          f.look = 0.5;
          if (!raiderNear(s, f.x, f.z, TOO_CLOSE)) return;
          // Too close: in with the others.
          f.act = null;
          f.fixed = false;
          f.way = route(s, [f.x, f.z], [f.outX, f.outZ]);
          f.until = -1;
        }
        if (f.mode === 'in') {
          // Out of a house that's gone, and on to the next.
          if (f.safe || f.house < 0 || byId.has(f.house)) return;
          f.hidden = false;
          rejoin(s, f);
        }
      } else {
        if (f.mode === 'in' && (f.safe || f.bed)) return; // a raid's over, but it's night: they stay in
        if (f.t < f.until) return;
        if (f.mode === 'in' && doorFor(s, f)) {
          f.mode = 'leave';
          return;
        }
        f.hidden = false;
        rejoin(s, f);
      }
    }
    // 9l: on the way to a door they no longer go in by (another bed, up again): that way is off.
    if (f.asked && f.mode === 'trail' && (f.door !== f.house || !(f.safe || f.bed))) rejoin(s, f);
    if (f.bed && !f.fear) homeward(s, f, dt);
    if (f.mode === 'work') {
      const o = f.stop!, sec = Math.max(o.sec, STINT[o.kind]), b = o.b >= 0 ? byId.get(o.b) : undefined;
      const over = o.kind === 'swap' ? f.t >= sec : (!o.open && f.t >= sec) || (o.b >= 0 && (!b || (o.kind === 'build' && !inHand(b)))) || (o.kind === 'fell' && !o.open && f.t > o.sec && (s.nodes[o.node]?.left ?? 0) <= 0);
      if (o.kind === 'shoot' && !o.hit && f.t >= LOOSE_AT) {
        const d = lying(o.node), [x, z] = d ? [d.x, d.z] : o.to!;
        if (!o.off) shots.push({ x: f.x, z: f.z, deer: o.node });
        o.off = true;
        o.hit = f.t >= LOOSE_AT + Math.hypot(x - f.x, z - f.z) / ARROW_SPEED;
      }
      if (!over) {
        f.speed = 0;
        f.act = o.kind === 'swap' ? null : f.spot!.clip(f.t);
        if (f.spot?.inside) f.hidden = true;
        if (o.kind === 'build') f.face = f.spot!.face;
        return;
      }
      // Straight on with the next stint at the same place.
      const at = f.pts[f.i - 1]!;
      for (let j = f.i; o.b >= 0 && o.kind !== 'swap' && j < f.pts.length && f.pts[j]!.s < at.s + 4; j++) {
        const p = f.pts[j]!;
        if (p.stop && p.stop.b === o.b && p.stop.kind === o.kind && b && p.load === f.load) {
          f.i = j + 1;
          f.stop = p.stop;
          f.t = 0;
          return;
        }
      }
      // The sim one hasn't gone on yet: finish the stroke.
      if (f.i >= f.pts.length && f.idle < 0.8 && !f.fear && f.t < sec + 2) return;
      const next = f.pts[f.i];
      if (next && o.kind !== 'swap') (f.load = next.load), (f.goods = next.goods);
      if (o.kind === 'swap') (f.mode = 'trail'), (f.stop = null), (f.fixed = false);
      else rejoin(s, f);
    }
    if (f.mode === 'rest') {
      const off = f.idle === 0;
      f.called = off ? f.called + dt : 0;
      if (off && (f.called > 1.2 || f.fear)) {
        const p = f.pts[f.i];
        if (p && !f.load) (f.load = f.pts[f.i]!.load), (f.goods = p.goods);
        rejoin(s, f);
      } else if (!f.way.length) {
        f.speed = 0;
        f.fixed = true;
        f.act = resting(f);
        const o = f.slot < 0 ? undefined : slots[f.slot];
        if (o) f.face = o.face;
        if (f.t > f.until) (f.fixed = false), rest(s, f);
        return;
      } else {
        f.act = null;
        f.fixed = false;
      }
    }
    f.look -= dt;
    if (f.look <= 0) {
      f.look = f.fear ? 0.3 : 0.5;
      const behind = f.s - (f.pts[f.i]?.s ?? f.s);
      if (f.mode === 'trail' && !f.way.length && behind > (f.fear ? 1 : 6)) shortCut(s, f, behind);
    }
    // ---- On foot
    let left = speedOf(f) * dt;
    const most = left;
    for (let guard = 0; left > 1e-6 && guard < 400; guard++) {
      const onWay = f.way.length > 0;
      if (!onWay && f.mode === 'trail' && !f.fear) {
        // A stop just ahead: straight to its place, not first to where the sim one stood.
        const here = f.pts[f.i];
        let begun = false;
        for (let j = f.i; here && j < f.pts.length && f.pts[j]!.s <= here.s + 2.5; j++) {
          const o = f.pts[j]!.stop;
          if (o?.kind === 'swap') break;
          if (o) { begun = begin(s, f, j); break; }
        }
        if (begun) continue;
      }
      const p = onWay ? null : f.mode === 'trail' ? f.pts[f.i] : undefined;
      // The sim one walked over something drawn there, or through a corner of a building: not a place to go, on to the next.
      if (p && !p.stop && (!free(s, p.x, p.z) || !clear(p.x, p.z, 0.3))) {
        f.i++;
        f.load = p.load;
        f.goods = p.goods;
        continue;
      }
      const wx = onWay ? f.way[0]![0] : p?.x, wz = onWay ? f.way[0]![1] : p?.z;
      if (wx === undefined || wz === undefined) break;
      const dx = wx - f.x, dz = wz - f.z, d = Math.hypot(dx, dz);
      // The sim one came out of a building on another side than it went in: round it, not through.
      if (!onWay && d > 0.9 && !straight(s, [f.x, f.z], [wx, wz], tileAt(f.x, f.z), tileAt(wx, wz))) {
        f.way = route(s, [f.x, f.z], [wx, wz]);
        if (f.way.length > 1) continue;
      }
      // Getting nowhere among things too close together: straight on for a moment (motion.ts still keeps them out).
      const key = wx * 7919 + wz;
      if (key !== f.goal || d < f.best - 0.05) (f.best = d), (f.jam = 0), (f.goal = key);
      if (f.jam >= JAM) f.side = 0; // not going round anything now, so they can arrive
      const go = d > 1e-6 && f.jam < JAM ? heading(s, f, dx / d, dz / d, d) : ([dx / (d || 1), dz / (d || 1)] as V2);
      if (go && d > 0.02) f.face = Math.atan2(go[0], go[1]);
      if (go && (d > left || f.side)) {
        const hop = f.side ? Math.min(left, 0.12) : left;
        f.x += go[0] * hop;
        f.z += go[1] * hop;
        left -= hop;
        f.jam = f.jam > JAM + 1.5 ? 0 : f.jam + (hop / most) * dt;
        continue;
      }
      if (go) {
        f.x = wx;
        f.z = wz;
        left -= d;
      }
      f.side = 0;
      if (onWay) {
        f.way.shift();
        if (f.way.length) continue;
        if (f.mode === 'goto') {
          f.mode = 'work';
          f.fixed = true;
          f.t = 0;
          f.face = f.spot!.face;
          break;
        }
        if (f.mode === 'rest' || (f.mode === 'cower' && f.until >= 0)) { f.t = 0; if (f.mode === 'cower') f.face = f.spot!.face; break; }
        if (f.mode === 'cower') { goIn(f); break; }
        continue;
      }
      f.i++;
      f.load = p!.load;
      f.goods = p!.goods;
      if (p!.stop?.kind === 'swap' && !f.fear) {
        const b = byId.get(p!.stop.b);
        if (!b) continue;
        const c = buildingCentre(b);
        f.stop = p!.stop;
        f.mode = 'work';
        f.fixed = true;
        f.t = 0;
        f.face = Math.atan2(c.x - f.x, c.z - f.z);
        break;
      }
    }
    const went = most - left;
    f.speed = went > 0 ? went / dt : 0;
    if (f.i > 256) (f.pts.splice(0, f.i - 1), (f.i = 1));
    // ---- Caught up
    if (f.mode !== 'trail' || f.way.length || f.i < f.pts.length) return;
    if (f.safe || f.bed) {
      const door = doorFor(s, f);
      if (door) {
        if (!near(f, door.front, 0.3)) {
          f.asked = true;
          f.door = f.house;
          f.way = route(s, [f.x, f.z], door.front);
          return;
        }
        f.asked = false;
        f.mode = 'enter';
        f.t = 0;
        return;
      }
      // At the keep: in, or down by its wall while they're still far off.
      const keep = keepOf(s), r = hash2(f.id * 3 + 1, f.turns++);
      // (Not a smith or a baker: a long apron over a short tunic won't fold small.)
      if (f.fear && keep && f.house === keep.id && r < 0.35 && !stiffApron(dressed(f.id, jobKind(s, f.id)).body) && !raiderNear(s, f.x, f.z, TOO_CLOSE + 12)) {
        const c = buildingCentre(keep), half = (BUILDINGS.keep.size * TILE) / 2 + 0.6, dx = f.x - c.x, dz = f.z - c.z, along = (hash2(f.id, 71) - 0.5) * 2 * (half - 1.3);
        const [nx, nz] = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz) || 1];
        const x = c.x + nx * half + nz * along, z = c.z + nz * half - nx * along;
        if (free(s, x, z) && ![...folk.values()].some((v) => v !== f && v.mode === 'cower' && Math.hypot(v.x - x, v.z - z) < 0.75 + (v.way.length ? 1 : 0))) {
          f.mode = 'cower';
          f.way = route(s, [f.x, f.z], [x, z]);
          f.spot = { x, z, face: Math.atan2(nx, nz), way: [], clip: () => 'cower' };
          f.until = 0;
          f.look = 1;
          f.load = 0;
          return;
        }
      }
      if (f.bed && !f.fear) {
        // The main building, or their work: in at the nearest side.
        const b = byId.get(f.house);
        if (b) {
          const side = BUILDINGS[b.kind].size * TILE - 0.5, edge = (v: number, lo: number): number => Math.min(lo + side, Math.max(lo + 0.5, v));
          const tent = b.work > 0 && b.kind !== 'keep' ? tentPlace(s, b) : null; // 9l: builders turn in at their tent
          const to = tent && free(s, tent.mouth[0], tent.mouth[1]) ? tent.mouth : outside(s, edge(f.x, b.x * TILE), edge(f.z, b.y * TILE));
          if (!near(f, to, 0.5)) {
            f.asked = true;
            f.door = f.house;
            f.way = route(s, [f.x, f.z], to);
            return;
          }
        }
      }
      f.asked = false;
      goIn(f);
    } else if (f.idle > 1.5) rest(s, f);
  };
  /** 9a: bedtime. A last few strokes, then home: along the trail without its stops, and straight there once it's near. */
  const homeward = (s: SimState, f: Folk, dt: number): void => {
    f.called += dt;
    if (f.mode === 'work' || f.mode === 'goto' || f.mode === 'rest') {
      if (f.called < 1 + hash2(f.id, 17) * 3) return;
      for (let j = f.i; j < f.pts.length; j++) f.pts[j]!.stop = null;
      rejoin(s, f);
      f.load = f.simLoad;
      f.goods = f.simGoods;
      return;
    }
    if (f.mode !== 'trail') return;
    const b = byId.get(f.house);
    if (!b || f.i >= f.pts.length) return;
    for (let j = f.i; j < f.pts.length; j++) f.pts[j]!.stop = null;
    const c = buildingCentre(b);
    if (Math.hypot(c.x - f.x, c.z - f.z) > NEAR_HOME || !free(s, f.x, f.z)) return; // 9l: out of the yard or bay they work in first
    f.i = f.pts.length;
    if (!f.asked) f.way = [];
    f.load = f.simLoad;
    f.goods = f.simGoods;
  };
  /** 9a: the front door of the house they're for, if its front is clear. */
  const doorFor = (s: SimState, f: Folk): DoorPlace | null => {
    const d = doorOf(byId.get(f.house));
    return d && free(s, d.front[0], d.front[1]) ? d : null;
  };
  /** 9a: at a house door: wait for it to open, then through it; in, or out and off. */
  const doorway = (s: SimState, f: Folk, dt: number): void => {
    const d = doorFor(s, f), going = f.mode === 'enter';
    f.act = null;
    f.speed = 0;
    const wanted = f.safe || f.bed;
    if (!d || (going && !wanted && !f.step)) {
      // The house is gone, or called off again before the door.
      f.hidden = false;
      f.step = null;
      return rejoin(s, f);
    }
    if (going && !wanted) return void (f.mode = 'leave');
    knocks.set(f.house, 0.45);
    f.fixed = true;
    const start = !f.step;
    if (!f.step && (doors.get(f.house) ?? 0) < OPEN) {
      if (going) f.face = d.face;
      return;
    }
    if (!going && f.hidden) {
      f.hidden = false;
      [f.x, f.z] = d.inside;
    }
    if (start) f.way = [d.bend, going ? d.inside : d.front];
    const end = going ? d.inside : d.front, to = f.way[0] ?? end, dx = to[0] - f.x, dz = to[1] - f.z, left = Math.hypot(dx, dz), hop = (f.fear ? 2.4 : 1.25) * dt;
    f.face = left > 0.02 ? Math.atan2(dx, dz) : going ? d.face : d.face + Math.PI;
    if (left > hop || f.way.length > 1) {
      const by = left > 1e-6 ? Math.min(1, hop / left) : 1;
      f.x += dx * by;
      f.z += dz * by;
      f.speed = hop / (dt || 1);
      if (left <= hop) f.way.shift();
      const deep = Math.hypot(d.inside[0] - d.front[0], d.inside[1] - d.front[1]);
      f.step = { b: f.house, up: Math.min(1, Math.max(0, 1.6 * (1 - Math.hypot(d.inside[0] - f.x, d.inside[1] - f.z) / deep))) };
      return;
    }
    [f.x, f.z] = to;
    f.step = null;
    f.fixed = false;
    if (going) goIn(f);
    else rejoin(s, f);
  };
  /** 11: a door opens for whoever goes in to work, and for somebody fetching or bringing something at it. */
  const callAt = (f: Folk): void => {
    const o = f.stop;
    if (!o || o.b < 0 || f.fear || (f.mode !== 'goto' && f.mode !== 'work')) return;
    if (f.mode === 'work' && f.t > (o.kind === 'swap' ? 1.2 : 0.3)) return;
    if (o.kind !== 'swap' && !f.spot?.inside) return;
    const d = doorOf(byId.get(o.b));
    if (d && Math.hypot(d.inside[0] - f.x, d.inside[1] - f.z) < 2.4) knocks.set(o.b, 0.45);
  };
  /** 9l: at the place they go in by, or as near as they get to it: a barrel or a woodpile may stand right there. */
  const near = (f: Folk, to: V2, by: number): boolean => Math.hypot(to[0] - f.x, to[1] - f.z) <= (f.asked ? BESIDE : by);
  /** Doors swing toward open while somebody wants them so, and shut after. */
  const swing = (dt: number): void => {
    for (const [id, t] of knocks) if (t > 0 || (doors.get(id) ?? 0) > 0) {
      const now = Math.min(1, Math.max(0, (doors.get(id) ?? 0) + (t > 0 ? dt / 0.35 : -dt / 0.6)));
      if (now > 0) doors.set(id, now);
      else doors.delete(id);
      knocks.set(id, t - dt);
    } else knocks.delete(id);
  };
  const goIn = (f: Folk): void => {
    f.mode = 'in';
    f.hidden = true;
    f.way = [];
    f.spot = null;
    f.act = null;
    f.fixed = false;
    f.speed = 0;
    f.load = 0;
    f.x = f.outX;
    f.z = f.outZ;
  };

  const reset = (s: SimState): void => {
    world = s;
    lastTick = -1;
    folk.clear();
    doors.clear();
    knocks.clear();
    hearth = null;
    rev = '';
  };

  return {
    tick(s) {
      if (s !== world || s.tick < lastTick) reset(s);
      lastTick = s.tick;
      syncTown(s);
      let n = 0;
      for (const u of s.units) if (u.kind === 'villager') (follow(s, u), (n += atEngine(u) ? 0 : 1));
      if (folk.size > n) {
        const ids = new Set(s.units.map((u) => u.id));
        for (const f of [...folk.values()]) if (!ids.has(f.id)) (leaveSlot(f), folk.delete(f.id));
      }
    },
    move(s, dt) {
      if (s !== world) reset(s); // another town: nobody of the old one
      if (dt <= 0) return;
      for (const f of folk.values()) for (let left = dt; left > 1e-6; left -= 0.25) live(s, f, Math.min(0.25, left));
      for (const f of folk.values()) callAt(f);
      swing(dt);
    },
    at: (id) => folk.get(id),
    aims: (deer) => due(deer, (o) => o.kind === 'shoot' && !o.hit),
    needs: (deer) => due(deer, () => true),
    shots,
    doors,
    hearth: () => hearth,
  };
}

/** 9d: how fast a hunter's arrow flies (m/s). */
export const ARROW_SPEED = 42;
/** 9q: where this villager works, for the clothes they wear. */
const jobKind = (s: SimState, id: number): Building['kind'] | null => { const job = s.units.find((u) => u.id === id)?.job ?? -1; return (job >= 0 && s.buildings.find((b) => b.id === job)?.kind) || null; };
/** At least this long (s) at a piece of work: a few good strokes, however quick the sim is. */
const STINT: Record<Stop['kind'], number> = { fell: 12, plant: 7, job: 9, build: 9, repair: 6, swap: 0.9, lift: 2.5, grave: 8, shoot: 2.5, dress: 5 };
const NEXT: readonly V2[] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
/** How far apart two people stand to talk. */
const CHAT = 0.95;
