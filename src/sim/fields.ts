// Fields (9b): rectangles of tiles dragged round a farmhouse, each with its own crop. They aren't in
// `grid`: people walk over them like roads, but nothing is built on them. A low fence runs round
// each with gaps (`gapAt`); villagers' paths step over the fence only when no gap is near
// (`fenceCuts`, read by field.ts, the path builder, which is another kind of field).

import { BUILDINGS, CROP, FIELD, GRID, GROUND, REFUND, WEATHER, type BuildableKind, type BuildingKind, type Crop } from './config.ts';
import { seasonOf } from './clock.ts';
import { walledIn } from './enclosed.ts';
import { inGrid, lampAt, tileIndex } from './grid.ts';
import { clearTrees, depositUnder } from './nodes.ts';
import { isRoad } from './roads.ts';
import { emit, removeBuilding } from './state.ts';
import { addToStores } from './stores.ts';
import { isYard } from './yards.ts';
import { isPasture } from './pastures.ts';
import { landProblem } from './territory.ts';
import { valleyFor } from './valley.ts';
import { soaked } from './weather.ts';
import { isKept } from './waiting.ts';
import type { LandProblem } from './landWords.ts';
import type { Building, Field, SimState } from './types.ts';

const NONE = new Int32Array(GRID * GRID);
const masks = new WeakMap<SimState, { rev: number; mask: Int32Array }>();

/** The field on each tile: its place in `s.fields` + 1, or 0 (cached per gridRev). */
function fieldMask(s: SimState): Int32Array {
  if (!s.fields.length) return NONE;
  let m = masks.get(s);
  if (!m || m.rev !== s.gridRev) {
    const mask = new Int32Array(GRID * GRID);
    s.fields.forEach((f, i) => {
      for (let y = f.y; y < f.y + f.h; y++) for (let x = f.x; x < f.x + f.w; x++) mask[tileIndex(x, y)] = i + 1;
    });
    masks.set(s, (m = { rev: s.gridRev, mask }));
  }
  return m.mask;
}

export const isField = (s: SimState, t: number): boolean => fieldMask(s)[t] !== 0;
export const fieldAt = (s: SimState, t: number): Field | null => s.fields[fieldMask(s)[t]! - 1] ?? null;
export const fieldsOf = (s: SimState, farm: number): Field[] => s.fields.filter((f) => f.farm === farm);
export const tilesOf = (s: SimState, farm: number): number => fieldsOf(s, farm).reduce((a, f) => a + f.w * f.h, 0);
/** 9c: what doesn't crowd a field: farm buildings, the main building, defences and what stands in the open. */
const COUNTRY: ReadonlySet<BuildingKind> = new Set(['keep', 'farm', 'windmill', 'granary', 'gatherer', 'coop', 'pigpen', 'byre', 'woodcutter', 'forester', 'quarry', 'mine', 'well', 'lamp', 'wall', 'gate', 'tower', 'stairtower', 'enginetower', 'outpost', 'scoutpost']);

export interface Ground {
  /** What a field there bears, as a share of a full crop. */
  share: number;
  /** Town buildings crowding it, and whether it's inside the walls. */
  crowd: number;
  walled: boolean;
  meadow: boolean;
}

/** 9c: how good the ground of a rectangle is for a field (GROUND). */
export function fieldGround(s: SimState, r: Pick<Field, 'x' | 'y' | 'w' | 'h'>): Ground {
  let crowd = 0;
  for (const b of s.buildings) {
    if (COUNTRY.has(b.kind)) continue;
    const n = BUILDINGS[b.kind].size;
    const dx = Math.max(r.x - b.x - n, b.x - r.x - r.w, 0);
    const dy = Math.max(r.y - b.y - n, b.y - r.y - r.h, 0);
    if (dx * dx + dy * dy < GROUND.near * GROUND.near) crowd++;
  }
  const t = tileIndex(Math.min(GRID - 1, r.x + (r.w >> 1)), Math.min(GRID - 1, r.y + (r.h >> 1)));
  const walled = walledIn(s)[t] === 1;
  let meadow = false;
  if (s.territory) {
    const v = valleyFor(s.seed);
    meadow = v.regions[v.regionOf[t]!]?.kind === 'meadow';
  }
  const share = (walled ? GROUND.least : Math.max(GROUND.least, 1 - crowd * GROUND.each)) * (meadow ? GROUND.meadow : 1);
  return { share, crowd, walled, meadow };
}

const grounds = new WeakMap<SimState, { key: string; share: Map<number, number> }>();

/** A field's share of a full crop (cached until a building comes, goes or is finished). */
export function groundOfField(s: SimState, f: Field): number {
  const key = `${s.gridRev}|${s.walkRev}|${s.buildings.length}`;
  let c = grounds.get(s);
  if (c?.key !== key) grounds.set(s, (c = { key, share: new Map() }));
  let n = c.share.get(f.id);
  if (n === undefined) c.share.set(f.id, (n = fieldGround(s, f).share));
  return n;
}

/** The most a field can bear, on its ground (9c). */
export const cropMax = (s: SimState, f: Field): number => Math.round(f.w * f.h * CROP.perTile[f.crop] * groundOfField(s, f));

/** Is there a gap in the fence at tile i of a side n tiles long? The second tile and every fourth after it, but never the last (that would leave a loose corner). */
export const gapAt = (i: number, n: number): boolean => (n < 2 ? i === 0 : i % 4 === 1 && (n < 3 || i < n - 1));

/** What a farmhouse with `n` tiles of field has paid for them, in wood. */
export const fieldPrice = (n: number): number => Math.max(0, Math.min(n, FIELD.cheap) - FIELD.free) + Math.max(0, n - FIELD.cheap) * FIELD.dear;

export type FieldProblem = 'outside' | 'blocked' | 'road' | 'field' | 'yard' | 'pasture' | 'deposit' | 'small' | 'noFarm' | 'full' | 'wood' | Exclude<LandProblem, null> | null;

export const FIELD_SAY: Record<'outside' | 'blocked' | 'road' | 'field' | 'yard' | 'pasture' | 'deposit' | 'small' | 'noFarm' | 'full' | 'wood', string> = {
  outside: 'That is outside the valley.',
  blocked: 'Something stands there, or waits its turn to.',
  road: 'A road runs there: fields go beside roads.',
  field: 'There is a field there already.',
  yard: 'There is a graveyard there.',
  pasture: 'There is a pasture there: take it up first.',
  deposit: 'Stone or ore lies there: nothing will grow.',
  small: `A field is at least ${FIELD.least} by ${FIELD.least}.`,
  noFarm: `A field has to lie within ${FIELD.reach} tiles of a farmhouse.`,
  full: `One farmhouse works at most ${FIELD.most} tiles of field: build another.`,
  wood: 'Not enough wood for the fence.',
};

export interface FieldPlan {
  x: number;
  y: number;
  w: number;
  h: number;
  /** The farmhouse that would work it, or -1. */
  farm: number;
  wood: number;
  problem: FieldProblem;
}

const spare = (kind: BuildableKind): number => BUILDINGS[kind].size - 1;

/** Does every tile of the rectangle lie within reach of farmhouse b? */
function inReach(b: Building, x: number, y: number, w: number, h: number): boolean {
  const e = spare('farm');
  return x >= b.x - FIELD.reach && y >= b.y - FIELD.reach && x + w - 1 <= b.x + e + FIELD.reach && y + h - 1 <= b.y + e + FIELD.reach;
}

/** What keeps tile (x, y) from being field (9p: or pasture), or null. */
export function tileTaken(s: SimState, x: number, y: number): FieldProblem {
  if (!inGrid(x, y)) return 'outside';
  const t = tileIndex(x, y);
  if ((s.grid[t] && !lampAt(s, x, y)) || isKept(s, t)) return 'blocked'; // 7i: a lamp post gives way; 18: a site that waits doesn't
  if (isRoad(s, t)) return 'road';
  if (isField(s, t)) return 'field';
  if (isYard(s, t)) return 'yard';
  if (isPasture(s, t)) return 'pasture';
  if (depositUnder(s, x, y, 1)) return 'deposit';
  return landProblem(s, 'lamp', x, y);
}

/** What a drag between two tiles would lay, for the ghost and `dragField`. `farm`: only that farmhouse. */
export function fieldPlan(s: SimState, x0: number, y0: number, x1: number, y1: number, farm = -1): FieldPlan {
  const x = Math.min(x0, x1);
  const y = Math.min(y0, y1);
  const w = Math.abs(x1 - x0) + 1;
  const h = Math.abs(y1 - y0) + 1;
  const p: FieldPlan = { x, y, w, h, farm: -1, wood: 0, problem: null };
  let near = false;
  let best = Infinity;
  for (const b of s.buildings) {
    if (b.kind !== 'farm' || (farm >= 0 && b.id !== farm) || !inReach(b, x, y, w, h)) continue;
    near = true;
    const has = tilesOf(s, b.id);
    if (has + w * h > FIELD.most) continue;
    const d = (b.x + 1 - x - w / 2) ** 2 + (b.y + 1 - y - h / 2) ** 2;
    if (d >= best) continue;
    best = d;
    p.farm = b.id;
    p.wood = fieldPrice(has + w * h) - fieldPrice(has);
  }
  if (w < FIELD.least || h < FIELD.least) return { ...p, problem: 'small' };
  if (p.farm < 0) return { ...p, problem: near || w * h > FIELD.most ? 'full' : 'noFarm' };
  for (let ty = y; ty < y + h; ty++) {
    for (let tx = x; tx < x + w; tx++) {
      const why = tileTaken(s, tx, ty);
      if (why) return { ...p, problem: why };
    }
  }
  if (s.wood < p.wood) p.problem = 'wood';
  return p;
}

function lay(s: SimState, p: FieldPlan, crop: Crop): Field {
  for (let ty = p.y; ty < p.y + p.h; ty++) {
    for (let tx = p.x; tx < p.x + p.w; tx++) {
      const l = lampAt(s, tx, ty);
      if (l) removeBuilding(s, l);
    }
  }
  s.wood -= p.wood;
  addToStores(s, 'wood', clearTrees(s, p.x, p.y, p.w, p.h));
  const over = (x: number, y: number, n: number): boolean => x < p.x + p.w && p.x < x + n && y < p.y + p.h && p.y < y + n;
  s.ruins = s.ruins.filter((r) => !over(r.x, r.y, BUILDINGS[r.kind].size));
  const f: Field = { id: s.nextId++, farm: p.farm, x: p.x, y: p.y, w: p.w, h: p.h, crop, grown: 0, peak: 0 };
  s.fields.push(f);
  s.gridRev++;
  return f;
}

/** The 'field' command. */
export function dragField(s: SimState, x0: number, y0: number, x1: number, y1: number, crop: Crop, say: (p: Exclude<FieldProblem, null>) => string): Field | null {
  const p = fieldPlan(s, x0, y0, x1, y1);
  if (p.problem) {
    emit(s, 'denied', say(p.problem));
    return null;
  }
  return lay(s, p, crop);
}

/** The field a new farmhouse comes with: 3×3, on the first side with room (none if there isn't). */
export function starterField(s: SimState, b: Building): Field | null {
  const n = FIELD.starter;
  const e = BUILDINGS.farm.size;
  for (const along of [0, -1]) {
    for (const [x, y] of [[b.x + along, b.y + e], [b.x + e, b.y + along], [b.x - n, b.y + along], [b.x + along, b.y - n]] as const) {
      const p = fieldPlan(s, x, y, x + n - 1, y + n - 1, b.id);
      if (!p.problem) return lay(s, p, 'veg');
    }
  }
  return null;
}

/** The 'crop' command: what's growing is dug in, so in autumn it waits for the harvest. */
export function setCrop(s: SimState, id: number, crop: Crop): void {
  const f = s.fields.find((o) => o.id === id);
  if (!f || f.crop === crop) return;
  if (seasonOf(s.tick) === 'autumn' && f.grown > 0) return void emit(s, 'denied', 'Bring the harvest in first, then change the crop.');
  f.crop = crop;
  f.grown = f.peak = 0;
}

/** The wood that comes back for a field taken up: half of what its tiles cost. */
export function fieldRefund(s: SimState, f: Field): number {
  const has = tilesOf(s, f.farm);
  return Math.floor((fieldPrice(has) - fieldPrice(has - f.w * f.h)) * REFUND);
}

/** Takes up a field; half the wood its fence cost comes back. */
export function removeField(s: SimState, f: Field): void {
  s.wood += fieldRefund(s, f);
  s.fields = s.fields.filter((o) => o !== f);
  s.gridRev++;
}

/** A farmhouse is gone, and its fields with it. */
export function dropFields(s: SimState, farm: number): void {
  s.fields = s.fields.filter((f) => f.farm !== farm);
}

/** Tile i of a field as the farmers walk it: up one furrow and down the next. */
export function furrow(f: Field, i: number): number {
  const k = ((i % (f.w * f.h)) + f.w * f.h) % (f.w * f.h);
  const row = k % f.h;
  const col = (k - row) / f.h;
  return tileIndex(f.x + col, f.y + (col % 2 ? f.h - 1 - row : row));
}

/**
 * Where a farmer of b works next: in spring and summer the field furthest behind, in autumn one
 * that still stands (skipping crops the stores have no room for). A tile, or why there's nothing to do.
 */
export function pickFieldTile(s: SimState, b: Building, worker: number, full: (c: Crop) => boolean): number | string {
  const own = fieldsOf(s, b.id);
  if (!own.length) return 'It has no field: drag one near it.';
  const season = seasonOf(s.tick);
  if (season === 'winter') return 'Fallow until spring.';
  const slot = Math.max(0, b.workers.indexOf(worker));
  if (season === 'autumn') {
    const ripe = own.filter((f) => f.grown > 0);
    if (!ripe.length) return 'Harvest is in.';
    const f = ripe.find((o) => !full(o.crop));
    if (!f) return 'The stores are full of its crop.';
    return furrow(f, Math.floor((1 - f.grown / f.peak) * f.w * f.h) + slot);
  }
  let best: Field | null = null;
  for (const f of own) if (f.grown < cropMax(s, f) && (!best || f.grown / cropMax(s, f) < best.grown / cropMax(s, best))) best = f;
  if (!best) return 'The crop is growing.';
  return furrow(best, Math.floor(best.grown / CROP.tend) + slot * Math.ceil((best.w * best.h) / 2));
}

/** A tending cycle done on field f. */
export function tend(s: SimState, f: Field): void {
  // 9c: what grew before the town crowded in stays.
  f.grown = Math.max(f.grown, Math.min(cropMax(s, f), f.grown + CROP.tend * (soaked(s) ? WEATHER.crops : 1)));
  f.peak = Math.max(f.peak, f.grown);
}

/** Winter: what wasn't brought in rots where it stands. Called at dawn. */
export function restFields(s: SimState): void {
  if (seasonOf(s.tick) === 'winter') for (const f of s.fields) f.grown = f.peak = 0;
}

const cuts = new WeakMap<SimState, { rev: number; cut: Uint8Array }>();

/** Steps that would climb a fence (a field's, 9m a graveyard's, or 9p a pasture's): a bit per NEIGHBOURS direction for each tile (`dirs`), or null with none. */
export function fenceCuts(s: SimState, dirs: ReadonlyArray<readonly [number, number, number]>): Uint8Array | null {
  if (!s.fields.length && !s.yards.length && !s.pastures.length) return null;
  const hit = cuts.get(s);
  if (hit && hit.rev === s.gridRev) return hit.cut;
  const cut = new Uint8Array(GRID * GRID);
  const mark = (x: number, y: number, dx: number, dy: number): void => {
    const k = dirs.findIndex((d) => d[0] === dx && d[1] === dy);
    const back = dirs.findIndex((d) => d[0] === -dx && d[1] === -dy);
    if (inGrid(x, y)) cut[tileIndex(x, y)]! |= 1 << k;
    if (inGrid(x + dx, y + dy)) cut[tileIndex(x + dx, y + dy)]! |= 1 << back;
  };
  for (const f of [...s.fields, ...s.yards, ...s.pastures]) {
    for (let i = 0; i < f.w; i++) {
      for (const [y, dy] of [[f.y, -1], [f.y + f.h - 1, 1]] as const) {
        if (!gapAt(i, f.w)) mark(f.x + i, y, 0, dy);
        for (const dx of [-1, 1]) mark(f.x + i, y, dx, dy);
      }
    }
    for (let i = 0; i < f.h; i++) {
      for (const [x, dx] of [[f.x, -1], [f.x + f.w - 1, 1]] as const) {
        if (!gapAt(i, f.h)) mark(x, f.y + i, dx, 0);
        for (const dy of [-1, 1]) mark(x, f.y + i, dx, dy);
      }
    }
  }
  // 9l: nor diagonally past a fence's corner, outside it: walkers drifted onto the corner tile, whose own way led back round, and circled there for days.
  for (const f of [...s.fields, ...s.yards, ...s.pastures]) {
    for (const dx of [-1, 1] as const) for (const dy of [-1, 1] as const) mark(dx < 0 ? f.x - 1 : f.x + f.w, dy < 0 ? f.y : f.y + f.h - 1, -dx, dy);
  }
  cuts.set(s, { rev: s.gridRev, cut });
  return cut;
}
