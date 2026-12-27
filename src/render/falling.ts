// 19: placing and destroying, seen and heard. `Falling` compares the sim's state with what it was a moment
// ago and keeps what is dropping, collapsing, tipping over and puffing up because of it, and the sounds each
// makes as it lands. It reads the sim and never writes it; fallingView.ts draws it. No three.js here.

import type { Cue } from '../audio/ears.ts';
import { BUILDINGS, GRID, TILE } from '../sim/config.ts';
import { tileIndex, tileOfMetres } from '../sim/grid.ts';
import { treePos } from '../sim/nodes.ts';
import { hash2 } from '../sim/rng.ts';
import type { Building, SimState } from '../sim/types.ts';

/** A placed building comes down from LIFT metres in DROP seconds. */
export const DROP = 0.28;
export const LIFT = 1.7;
const BOUNCE = 0.16;
/** How long a building takes to fall (s), and a tree to tip over. */
export const COLLAPSE = 2.1;
export const TIP = 1.25;
/** A felled tree lies this long, one cleared away for a building or a road only so long, then it sinks. */
export const LIES = 5;
export const LIES_CLEARED = 1;
export const SINKS = 1.4;
/** Road stones: down (or up and down), then gone into the road. */
export const STONES = 0.75;
/** The most of each at once; past that the oldest go first. */
export const CAPS = { trees: 96, puffs: 260, stones: 180, falls: 60 } as const;
/** A tree with less free ground than this doesn't tip: it sinks where it stands. */
const LEAST = 1.2;
/** The man who cut it stood this near (m). */
const CUTTER = 4;

/** `own`: begun while the game was paused, by the player's own click: it plays on through the pause. */
interface Timed { age: number; own: boolean }
export interface Drop extends Timed { id: number; x: number; z: number; size: number; stone: boolean; landed: boolean }
export interface Fall extends Timed { id: number; x: number; z: number; size: number; broke: boolean; seed: number }
export interface TreeFall extends Timed {
  k: number; x: number; z: number;
  /** Which way it falls, how far its foot is pushed that way first (off a building's ground), and its size at the end, as a share. */
  dx: number; dz: number; shift: number; shrink: number;
  /** No room at all: it only sinks. */
  upright: boolean;
  lies: number; h: number; landed: boolean;
}
export interface Stone extends Timed { x: number; z: number; up: boolean; cobble: boolean; seed: number }
export type Dirt = 'earth' | 'stone' | 'wood' | 'leaf';
export interface Puff extends Timed { x: number; z: number; y: number; life: number; r: number; way: number; far: number; rise: number; dirt: Dirt }
export interface TreeSize { h: number; r: number }

export interface Look {
  /** Real seconds since the last look. */
  dt: number;
  paused: boolean;
  speed: number;
  /** How big a tree is drawn. */
  tree?(k: number): TreeSize | null;
  /** Share of the puffs (the quality settings). */
  share?: number;
}

const STONY = new Set<Building['kind']>(['stairtower', 'enginetower', 'church', 'quarry', 'mine', 'smelter', 'forge', 'well']);
export const isStone = (b: Pick<Building, 'kind' | 'grade'>): boolean => STONY.has(b.kind) || ((b.kind === 'wall' || b.kind === 'gate' || b.kind === 'tower') && b.grade > 0);

/**
 * Where a tree `h` tall with a crown `r` wide comes to lie: the free way nearest the one wanted (dx, dz).
 * Its foot may stand on blocked ground (a building was placed there): then it starts where that ends.
 * With no way free for all of it, the freest way, and `len` is how much of it has room.
 */
export function layDown(blocked: (x: number, z: number) => boolean, x: number, z: number, dx: number, dz: number, h: number, r: number): { dx: number; dz: number; shift: number; len: number } {
  const WAYS = 24, STEP = 0.25, want = Math.atan2(dz, dx);
  let best = { dx, dz, shift: 0, len: 0 }, score = -1;
  for (let i = 0; i < WAYS; i++) {
    // Nearest first: 0, 1 to the left, 1 to the right, 2 to the left...
    const a = want + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * ((Math.PI * 2) / WAYS), cx = Math.cos(a), cz = Math.sin(a);
    let shift = 0;
    while (shift < 16 && blocked(x + cx * shift, z + cz * shift)) shift += STEP;
    if (shift >= 16) continue;
    if (shift > 0) shift += 0.3;
    let len = 0, wide = true;
    for (; len < h; len += STEP) {
      const px = x + cx * (shift + len), pz = z + cz * (shift + len);
      // A trunk is as thick as a man: a corner it would only graze counts too.
      if (blocked(px, pz) || blocked(px - cz * 0.25, pz + cx * 0.25) || blocked(px + cz * 0.25, pz - cx * 0.25)) break;
      if (len > r && (blocked(px - cz * r * 0.7, pz + cx * r * 0.7) || blocked(px + cz * r * 0.7, pz - cx * r * 0.7))) wide = false;
    }
    const whole = len >= h;
    // All of it with room beside it, then its trunk alone, then the longest piece.
    const s = whole ? (wide ? 3 : 2) : len / h;
    if (s > score) (score = s), (best = { dx: cx, dz: cz, shift, len: whole ? h : Math.max(0, len - 0.5) });
    if (s === 3) break;
  }
  return best;
}

export class Falling {
  drops: Drop[] = [];
  falls: Fall[] = [];
  trees: TreeFall[] = [];
  stones: Stone[] = [];
  puffs: Puff[] = [];
  /** Since the last look: the buildings that began to fall (still drawn where they stood), the sounds, and how hard and where the ground shook. */
  gone: Fall[] = [];
  cues: Cue[] = [];
  jolts: { x: number; z: number; k: number }[] = [];
  /** How far over its place each dropping building is drawn (m), by id. */
  readonly lifts = new Map<number, number>();

  private s: SimState | null = null;
  private tick = -1;
  private grid = -1;
  private road = -1;
  private node = -1;
  private stood = new Map<number, Building>();
  private roads = new Set<number>();
  private cobbles = new Set<number>();
  private waits = new Set<number>();
  private up = new Uint8Array(0);
  private lost = false;
  private share = 1;
  private own = false;

  look(s: SimState, v: Look): void {
    this.gone = [];
    this.cues = [];
    this.jolts = [];
    this.share = v.share ?? 1;
    this.own = v.paused;
    const fresh = this.s !== s || s.tick < this.tick;
    if (fresh) {
      this.drops = []; this.falls = []; this.trees = []; this.stones = []; this.puffs = [];
      this.grid = this.road = this.node = -1;
      this.lost = s.outcome === 'lost';
    } else this.pass(v);
    this.compare(s, fresh, v);
    this.s = s;
    this.tick = s.tick;
    this.lifts.clear();
    for (const d of this.drops) this.lifts.set(d.id, d.age < DROP ? LIFT * (1 - (d.age / DROP) ** 2) : 0.09 * Math.sin((Math.PI * (d.age - DROP)) / BOUNCE));
  }

  private say(cue: Cue): void {
    // A dragged wall or a row of houses: two of a kind at a time are enough.
    if (this.cues.filter((c) => c.id === cue.id).length < 2) this.cues.push(cue);
  }

  /** Time goes on for everything under way. */
  private pass(v: Look): void {
    const on = <T extends Timed>(list: T[], ends: (e: T) => number): T[] => {
      for (const e of list) e.age += v.paused ? (e.own ? v.dt : 0) : v.dt * v.speed;
      return list.filter((e) => e.age < ends(e));
    };
    this.puffs = on(this.puffs, (p) => p.life);
    this.stones = on(this.stones, () => STONES);
    this.falls = on(this.falls, () => COLLAPSE + 0.4);
    this.drops = on(this.drops, () => DROP + BOUNCE);
    this.trees = on(this.trees, (t) => TIP + t.lies + SINKS);
    const landing = this.drops.filter((d) => !d.landed && d.age >= DROP);
    for (const d of landing) {
      d.landed = true;
      this.say({ id: d.stone ? 'placeStone' : 'place', x: d.x, z: d.z, gain: 1 + d.size * 0.1 });
      this.ring(d.x, d.z, d.size, landing.length, d.stone ? 'stone' : 'earth', d.own);
    }
    const down = this.trees.filter((t) => !t.landed && t.age >= TIP);
    for (const t of down) {
      t.landed = true;
      if (t.upright) continue;
      this.say({ id: 'treeDown', x: t.x + t.dx * t.h * 0.5, z: t.z + t.dz * t.h * 0.5 });
      const n = Math.ceil(7 / Math.sqrt(down.length));
      for (let i = 0; i < n; i++) {
        const at = t.shift + t.h * t.shrink * (0.35 + (0.6 * i) / n);
        this.puff({ x: t.x + t.dx * at, z: t.z + t.dz * at, r: 0.75, far: 1.1, rise: 0.5, life: 1.3, dirt: i % 2 ? 'leaf' : 'earth', own: t.own }, t.k + i);
      }
    }
  }

  private puff(p: Omit<Puff, 'age' | 'way' | 'y'> & { wait?: number; y?: number }, seed: number): void {
    if (hash2(seed, 91) >= this.share) return;
    const { wait = 0, ...rest } = p;
    this.puffs.push({ y: 0, ...rest, age: -wait, way: hash2(seed, 92) * Math.PI * 2, r: p.r * (0.75 + hash2(seed, 93) * 0.5), life: p.life * (0.8 + hash2(seed, 94) * 0.4) });
    if (this.puffs.length > CAPS.puffs) this.puffs.splice(0, this.puffs.length - CAPS.puffs);
  }

  /** Dust driven out from under something `size` tiles wide that came down, one of `many`. */
  private ring(x: number, z: number, size: number, many: number, dirt: Dirt, own: boolean, k = 1): void {
    const n = Math.max(2, Math.ceil(((5 + size * 3) * k) / Math.sqrt(many)));
    for (let i = 0; i < n; i++) {
      const a = ((i + hash2(i, Math.round(x)) * 0.6) / n) * Math.PI * 2, half = size * TILE * 0.5;
      this.puff({ x: x + Math.cos(a) * half * 0.9, z: z + Math.sin(a) * half * 0.9, r: (0.6 + size * 0.14) * (0.5 + 0.5 * k), far: 1.2, rise: 0.6, life: 1.3 * (0.6 + 0.4 * k), dirt, own }, Math.round(x * 31 + z * 17) + i);
    }
  }

  private compare(s: SimState, fresh: boolean, v: Look): void {
    const own = this.own;
    if (s.gridRev !== this.grid) {
      this.grid = s.gridRev;
      const now = new Map<number, Building>();
      for (const b of s.buildings) {
        now.set(b.id, b);
        if (fresh || this.stood.has(b.id)) continue;
        const size = BUILDINGS[b.kind].size;
        this.drops.push({ id: b.id, x: (b.x + size / 2) * TILE, z: (b.y + size / 2) * TILE, size, stone: isStone(b), age: 0, own, landed: false });
      }
      if (!fresh) {
        // What something else was put in the place of (a gate in a wall, a house on a lamp post) isn't knocked down.
        const lost = [...this.stood.values()].filter((b) => !now.has(b.id) && !this.covered(s, b));
        for (const b of lost) this.collapse(b, lost.length);
      }
      this.stood = now;
    }
    // The main building stays in the list when it falls, and the town with it.
    if (s.outcome === 'lost' && !this.lost) {
      const keep = s.buildings.find((b) => b.kind === 'keep');
      if (keep && !fresh) this.collapse(keep, 1);
    }
    this.lost = s.outcome === 'lost';
    if (s.roadRev !== this.road) {
      this.road = s.roadRev;
      const roads = new Set(s.roads), cobbles = new Set(s.cobbles);
      if (!fresh) this.paved(s, roads, cobbles);
      this.roads = roads;
      this.cobbles = cobbles;
    }
    // A site that has to wait: a small puff, and the drop when it's paid for.
    if (fresh || s.waiting.length !== this.waits.size || s.waiting.some((w) => !this.waits.has(w.id))) {
      for (const w of s.waiting) {
        if (fresh || this.waits.has(w.id)) continue;
        const size = BUILDINGS[w.kind].size;
        const at = w.kind === 'wall' ? w.tiles.filter((_, i) => i % Math.ceil(w.tiles.length / 12) === 0).map((t) => [t % GRID, Math.floor(t / GRID)] as const) : [[w.x, w.y] as const];
        for (const [x, y] of at) this.ring((x + size / 2) * TILE, (y + size / 2) * TILE, size, at.length, 'earth', own, 0.45);
        this.say({ id: 'place', x: (w.x + size / 2) * TILE, z: (w.y + size / 2) * TILE, gain: 0.3 });
      }
      this.waits = new Set(s.waiting.map((w) => w.id));
    }
    if (s.nodeRev !== this.node || s.nodes.length !== this.up.length) {
      this.node = s.nodeRev;
      this.felled(s, fresh, v);
    }
  }

  private covered(s: SimState, b: Building): boolean {
    const size = BUILDINGS[b.kind].size;
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) if (s.grid[tileIndex(b.x + dx, b.y + dy)]) return true;
    return b.kind === 'lamp' && s.roads.includes(tileIndex(b.x, b.y));
  }

  private collapse(b: Building, many: number): void {
    const size = BUILDINGS[b.kind].size, x = (b.x + size / 2) * TILE, z = (b.y + size / 2) * TILE;
    // Only what was beaten or burnt down has nothing left; what is taken down still had some.
    const broke = b.hp <= 0;
    const f: Fall = { id: b.id, x, z, size, broke, seed: hash2(b.id, 71), age: 0, own: this.own };
    this.falls.push(f);
    if (this.falls.length > CAPS.falls) this.falls.shift();
    this.gone.push(f);
    this.drops = this.drops.filter((d) => d.id !== b.id);
    this.say({ id: broke ? 'collapse' : 'knockDown', x, z, gain: b.kind === 'lamp' ? 0.4 : broke ? 1 + size * 0.06 : 0.8 + size * 0.08 });
    if (broke) this.jolts.push({ x, z, k: size });
    // Dust out of its foot while it falls, then hanging over the place.
    const n = Math.max(2, Math.ceil(((broke ? 8 : 6) + size * 5) / Math.sqrt(many)));
    const dirt: Dirt = isStone(b) || b.kind === 'keep' ? 'stone' : 'wood';
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, half = size * TILE * 0.5 * Math.sqrt((i + 0.5) / n);
      this.puff({
        x: x + Math.cos(a) * half, z: z + Math.sin(a) * half, y: broke ? hash2(i, b.id) * size * 0.6 : 0, wait: (broke ? 0.9 : 1.3) * hash2(b.id, i + 5),
        r: (0.7 + size * 0.2) * (broke ? 1.15 : 1), far: 0.8 + size * 0.35, rise: broke ? 1.5 : 0.9, life: 2.5, dirt: i % 3 ? dirt : 'earth', own: this.own,
      }, b.id * 37 + i);
    }
  }

  private paved(s: SimState, roads: Set<number>, cobbles: Set<number>): void {
    const laid: number[] = [], taken: number[] = [];
    for (const t of roads) if (!this.roads.has(t) || (cobbles.has(t) && !this.cobbles.has(t))) laid.push(t);
    for (const t of this.roads) if (!roads.has(t) && !s.grid[t]) taken.push(t); // (a gate or a wall over it isn't a road taken up)
    for (const [list, up] of [[laid, false], [taken, true]] as const) {
      if (!list.length) continue;
      const each = Math.max(1, Math.min(7, Math.floor(CAPS.stones / list.length)));
      const middle = list[list.length >> 1]!;
      this.say({ id: up ? 'gravelUp' : 'gravel', x: ((middle % GRID) + 0.5) * TILE, z: (Math.floor(middle / GRID) + 0.5) * TILE });
      for (const [n, t] of list.entries()) {
        const x = ((t % GRID) + 0.5) * TILE, z = (Math.floor(t / GRID) + 0.5) * TILE;
        for (let i = 0; i < each; i++) this.stones.push({ x: x + (hash2(t, i * 2) - 0.5) * TILE * 0.9, z: z + (hash2(t, i * 2 + 1) - 0.5) * TILE * 0.9, up, cobble: up ? this.cobbles.has(t) : cobbles.has(t), seed: hash2(t, i + 40), age: 0, own: this.own });
        if (n % Math.ceil(list.length / 45) === 0) for (let i = 0; i < 2; i++) this.puff({ x: x + (i - 0.5) * 0.9, z, r: 0.6, far: 0.7, rise: 0.4, life: 1.1, wait: up ? 0 : DROP * 0.8, dirt: 'earth', own: this.own }, t * 3 + i);
      }
    }
    if (this.stones.length > CAPS.stones) this.stones.splice(0, this.stones.length - CAPS.stones);
  }

  private felled(s: SimState, fresh: boolean, v: Look): void {
    const up = new Uint8Array(s.nodes.length), down: number[] = [];
    for (let k = 0; k < up.length; k++) {
      const n = s.nodes[k]!;
      if (n.kind !== 'tree') continue;
      up[k] = n.left > 0 && !n.sap ? 1 : 0;
      if (this.up[k] && !up[k]) down.push(k);
    }
    this.up = up;
    if (fresh || !down.length) return;
    const ash = new Set(s.ash.map((a) => a.t)), roads = new Set(s.roads);
    const blocked = (x: number, z: number): boolean => {
      const tx = tileOfMetres(x), ty = tileOfMetres(z);
      if (tx < 0 || ty < 0 || tx >= GRID || ty >= GRID) return false;
      const t = tileIndex(tx, ty);
      return s.grid[t] !== 0 || roads.has(t);
    };
    const men = s.units.filter((u) => u.kind === 'villager' || u.kind === 'general');
    for (const k of down.slice(-CAPS.trees)) {
      const n = s.nodes[k]!, cleared = n.grow < 0;
      if (!cleared && ash.has(n.t)) continue; // burnt where it stood
      const p = treePos(n), size = v.tree?.(k) ?? { h: 7 * p.size, r: 1.6 * p.size };
      let away = hash2(n.t, 77) * Math.PI * 2;
      const b = cleared && s.grid[n.t] ? this.stood.get(s.grid[n.t]!) : undefined;
      if (b) {
        const half = BUILDINGS[b.kind].size / 2;
        away = Math.atan2(p.z - (b.y + half) * TILE, p.x - (b.x + half) * TILE);
      } else if (!cleared) {
        let near = CUTTER;
        for (const u of men) {
          const d = Math.hypot(u.x - p.x, u.z - p.z);
          if (d < near) (near = d), (away = Math.atan2(p.z - u.z, p.x - u.x));
        }
      }
      const at = layDown(blocked, p.x, p.z, Math.cos(away), Math.sin(away), size.h, size.r);
      const upright = at.len < LEAST;
      this.trees.push({ k, x: p.x, z: p.z, dx: at.dx, dz: at.dz, shift: upright ? 0 : at.shift, shrink: upright ? 1 : Math.min(1, at.len / size.h), upright, lies: upright ? 0 : cleared ? LIES_CLEARED : LIES, h: size.h, landed: false, age: 0, own: this.own });
      this.say({ id: 'treeCrack', x: p.x, z: p.z });
    }
    if (this.trees.length > CAPS.trees) this.trees.splice(0, this.trees.length - CAPS.trees);
  }
}

/** How far over a tree is (0 standing, 1 lying): slowly at first, then all at once, with a small bounce. */
export function tipped(age: number): number {
  const t = age / TIP;
  if (t <= 0) return 0;
  if (t < 1) return t ** 2.6;
  const b = (age - TIP) / 0.35;
  return b < 1 ? 1 - 0.045 * Math.sin(Math.PI * b) : 1;
}
