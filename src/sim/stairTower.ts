// 7m: the stair tower's shape, as plain numbers. A stone tower of 2 x 2 tiles with a room inside, stairs
// round its walls up to the wall walk (2.2 m) and on up to the roof (5.8 m). The way men move in it, the
// general's collisions, the drawn model (render/city/stairTower.ts) and the checks all read this file, so
// what's drawn and what's solid can't drift apart. Pure: no trig, no clock, no DOM.
//
// The plan, seen from above, in the tower's own metres (x right, z down, the middle at 0, 0):
//
//        slot 0    slot 1            The stairs start on the left, climb round the corner tile at the
//      +---------+---------+         top left and arrive at the top right (S1). The second flight
//   7  | S S s s | landing | 2       starts above the first, follows it, then turns down the right
//      | S       |  (S2)   |         side to the roof. So only the corner tile the stairs start in has
//      +---------+---------+         no room for an opening: the other six slots can hold the door (on
//   6  | foot    |         | 3       the ground) or a doorway onto a wall walk. `turn` turns the whole
//      |         |         |         plan clockwise in quarter turns to keep that corner off the walls.
//      +---------+---------+
//        slot 5    slot 4

/** Half the tower outside and inside: its walls are 0.45 m thick. */
export const OUT = 2;
export const IN = 1.55;
/** Floors: the wall walk's, and the roof's. */
export const FLOOR = 2.2;
export const ROOF = 5.8;
/** Steps: height, depth, and the inner edge of the 0.85 m wide stairs. */
export const RISE = 0.2;
export const TREAD = 0.25;
export const EDGE = 0.7;
/** The first flight: where it starts on the left side, its steps before, in and after the corner. */
export const FOOT = 0.05;
const N1 = 10;
/** The second flight: 3 + 2 + 6 + 2 + 4 steps, the last one the roof's edge. */
export const TREAD_N = 1.4 / 6;
const N2 = 17;
/** Where the landing starts, and the roof's opening. */
export const LAND = -EDGE + 5 * TREAD;
export const HATCH = -0.2;
export const TOP = -EDGE + 4 * TREAD;
/** Rails: thickness and height over the floor beside them. */
export const RAIL = 0.12;
export const RAIL_H = 0.9;
/** Openings: width, and height over their floor. */
export const DOOR_W = 1;
export const DOOR_H = 1.95;
/** A man in the tower: his body's radius, the step he can take, and the part of him that hits things. */
export const BODY = 0.25;
const STEP_UP = 0.35;
const STEP_DOWN = 0.6;
const LOW = 0.45;
const HIGH = 1.72;

export interface Solid { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }

/** The middle of each slot's opening on the outer face, clockwise from the top left. */
export const SLOTS: readonly (readonly [number, number])[] = [[-1, -2], [1, -2], [2, -1], [2, 1], [1, 2], [-1, 2], [-2, 1], [-2, -1]];
/** The way out of each slot. */
export const outOf = (k: number): readonly [number, number] => ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const)[k >> 1]!;
/** The two slots with no room for an opening (the corner the stairs start in), for a plan turned `turn` quarter turns. */
export const closedSlots = (turn: number): readonly [number, number] => [(2 * turn) % 8, (2 * turn + 7) % 8];

/** Turn a point clockwise by `q` quarter turns (exact). */
export function quarter(x: number, z: number, q: number): [number, number] {
  switch (((q % 4) + 4) % 4) {
    case 1: return [-z, x];
    case 2: return [-x, -z];
    case 3: return [z, -x];
    default: return [x, z];
  }
}

/** How many steps up the first flight (x, z) is, from -0.5 (the floor before it) to 10.5 (the landing); null off it. */
export function flight1(x: number, z: number): number | null {
  if (x < -IN || z < -IN) return null;
  let n: number;
  if (z > -EDGE && x <= -EDGE + RAIL) n = (FOOT - z) / TREAD;
  else if (x <= -EDGE && z <= -EDGE) n = 3 + 2 * corner(-x - EDGE, -z - EDGE);
  else if (z <= -EDGE + RAIL && x > -EDGE) n = 5 + (x + EDGE) / TREAD;
  else return null;
  return n < -0.5 || n > N1 + 0.5 ? null : n;
}

/** The same for the second flight, from -0.5 to 17.5 (the roof). */
export function flight2(x: number, z: number): number | null {
  if (x < -IN || z < -IN || x > IN) return null;
  let n: number;
  if (x <= EDGE && (x <= -EDGE + RAIL || z <= -EDGE + RAIL)) {
    if (z > -EDGE && x <= -EDGE + RAIL) n = (FOOT - z) / TREAD;
    else if (x <= -EDGE) n = 3 + 2 * corner(-x - EDGE, -z - EDGE);
    else n = 5 + (x + EDGE) / TREAD_N;
  } else if (x > EDGE && z <= -EDGE) n = 11 + 2 * corner(-z - EDGE, x - EDGE);
  else if (x >= EDGE - RAIL && z > -EDGE) n = 13 + (z + EDGE) / TREAD;
  else return null;
  return n < -0.5 || n > N2 + 0.5 ? null : n;
}

/** Round a corner step: 0 on the side you come in by (b = 0), 1 on the side you leave by (a = 0). */
const corner = (a: number, b: number): number => (a + b < 1e-9 ? 0.5 : b / (a + b));

/** Every height a man can stand at over (x, z), lowest first. The stairs are read as a slope through the middle of their steps. */
export function floorsAt(x: number, z: number): number[] {
  const out: number[] = [];
  const a = flight1(x, z);
  const b = flight2(x, z);
  const left = x <= -EDGE + RAIL;
  const back = z <= -EDGE + RAIL;
  const under1 = (left && z < FOOT) || (back && x < LAND);
  if (!under1 && !(a !== null && a < 0)) out.push(0);
  if (a !== null) out.push(RISE * (a + 0.5));
  if (!under1 && !(a !== null && a > N1 - 1e-6) && !(b !== null && b < 0)) out.push(FLOOR);
  if (b !== null) out.push(FLOOR + RISE * (b + 0.5));
  const open = (back && x > HATCH) || (x >= EDGE - RAIL && z < TOP);
  // The roof runs on over the tops of the walls, out to the parapet.
  const inside = x <= IN && z >= -IN;
  if (!(open && inside) && !(b !== null && b > N2 - 1e-6)) out.push(ROOF);
  return out;
}

/** The floor a man at height h steps onto at (x, z): the highest within a step of his feet, or null. */
export function floorFrom(x: number, z: number, h: number): number | null {
  let best: number | null = null;
  for (const f of floorsAt(x, z)) if (f <= h + STEP_UP && f >= h - STEP_DOWN && (best === null || f > best)) best = f;
  return best;
}

/** The rails, and the stairs' blind end under the landing. */
export const RAILS: readonly Solid[] = [
  { x0: -EDGE, x1: -EDGE + RAIL, z0: -EDGE, z1: FOOT, y0: 0, y1: 3.9 },
  { x0: -EDGE, x1: LAND, z0: -EDGE, z1: -EDGE + RAIL, y0: 0, y1: 5.3 },
  { x0: LAND, x1: EDGE, z0: -EDGE, z1: -EDGE + RAIL, y0: 4.2, y1: 5.6 },
  { x0: EDGE - RAIL, x1: EDGE, z0: -EDGE, z1: TOP, y0: 4.2, y1: ROOF + RAIL_H },
  { x0: HATCH - RAIL, x1: HATCH, z0: -IN, z1: -EDGE, y0: ROOF, y1: ROOF + RAIL_H },
  { x0: HATCH - RAIL, x1: EDGE, z0: -EDGE, z1: -EDGE + RAIL, y0: ROOF, y1: ROOF + RAIL_H },
  { x0: LAND - RAIL, x1: LAND, z0: -IN, z1: -EDGE, y0: 0, y1: 1.75 },
];

/** The tower's walls with its openings cut out: `door` a slot or -1, `walks` the slots with a doorway onto a wall. In the plan's own turn. */
export function wallsOf(door: number, walks: readonly number[]): Solid[] {
  const out: Solid[] = [];
  const top = ROOF;
  for (let side = 0; side < 4; side++) {
    // Along the top side, left to right; then turned round.
    const put = (a: number, b: number, y0: number, y1: number): void => {
      if (b - a < 1e-9 || y1 - y0 < 1e-9) return;
      const [px, pz] = quarter(a, -OUT, side);
      const [qx, qz] = quarter(b, -IN, side);
      out.push({ x0: Math.min(px, qx), x1: Math.max(px, qx), z0: Math.min(pz, qz), z1: Math.max(pz, qz), y0, y1 });
    };
    let from = -OUT;
    for (const half of [0, 1]) {
      const k = side * 2 + half;
      const c = half ? 1 : -1;
      const floor = k === door ? 0 : walks.includes(k) ? FLOOR : -1;
      if (floor < 0) continue;
      put(from, c - DOOR_W / 2, -1, top);
      put(c - DOOR_W / 2, c + DOOR_W / 2, -1, floor);
      put(c - DOOR_W / 2, c + DOOR_W / 2, floor + DOOR_H, top);
      from = c + DOOR_W / 2;
    }
    put(from, OUT, -1, top);
    // The parapet stands on the walls' outer edge and hangs over a little.
    const [px, pz] = quarter(-OUT - 0.4, -OUT - 0.4, side);
    const [qx, qz] = quarter(OUT + 0.4, -OUT, side);
    out.push({ x0: Math.min(px, qx), x1: Math.max(px, qx), z0: Math.min(pz, qz), z1: Math.max(pz, qz), y0: ROOF - 0.7, y1: ROOF + 1 });
  }
  return out;
}

/** Push a man standing at height h out of the solids he touches (a circle against boxes). */
export function pushOut(solids: readonly Solid[], x: number, z: number, h: number, r = BODY): [number, number] {
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (const s of solids) {
      if (s.y1 <= h + LOW || s.y0 >= h + HIGH) continue;
      const nx = Math.max(s.x0, Math.min(s.x1, x));
      const nz = Math.max(s.z0, Math.min(s.z1, z));
      const dx = x - nx;
      const dz = z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r - 1e-9) continue;
      moved = true;
      if (d2 > 1e-12) {
        const d = Math.sqrt(d2);
        x = nx + (dx / d) * r;
        z = nz + (dz / d) * r;
        continue;
      }
      // His middle is inside it: out by the nearest side.
      const w = [x - s.x0, s.x1 - x, z - s.z0, s.z1 - z];
      const m = Math.min(...w);
      if (m === w[0]) x = s.x0 - r;
      else if (m === w[1]) x = s.x1 + r;
      else if (m === w[2]) z = s.z0 - r;
      else z = s.z1 + r;
    }
    if (!moved) break;
  }
  return [x, z];
}

/** Is he clear of every solid at (x, z), height h? */
export const clear = (solids: readonly Solid[], x: number, z: number, h: number, r = BODY): boolean => {
  for (const s of solids) {
    if (s.y1 <= h + LOW || s.y0 >= h + HIGH) continue;
    const dx = x - Math.max(s.x0, Math.min(s.x1, x));
    const dz = z - Math.max(s.z0, Math.min(s.z1, z));
    if (dx * dx + dz * dz < r * r - 1e-6) return false;
  }
  return true;
};

/** What a man's head can hit over (x, z): the underside of the lowest floor or flight above height h (Infinity on the roof). */
export function ceilingOver(x: number, z: number, h: number): number {
  let best = Infinity;
  const b = flight2(x, z);
  // A step's stone reaches 0.25 m down from its top; the slope runs through the middle of the steps.
  if (b !== null && b >= 0 && b <= N2) best = FLOOR + RISE * Math.max(1, Math.ceil(b)) - 0.25;
  if (best < h + 0.5) best = Infinity;
  const left = x <= -EDGE;
  const back = z <= -EDGE;
  if (h < FLOOR - 0.5 && !((left && z < FOOT) || (back && x < LAND))) best = Math.min(best, FLOOR - 0.2);
  if (h < ROOF - 0.5 && !((back && x > HATCH) || (x >= EDGE && z < TOP))) best = Math.min(best, ROOF - 0.2);
  return best;
}

export type Point = readonly [number, number, number];
const MID = (IN + EDGE) / 2;
const HUB: Point = [0.4, 0.4, 0];
/** Up the first flight, from the foot of the stairs to the landing. */
export const UP1: readonly Point[] = [[-MID, 0.45, 0], [-MID, -EDGE, 0], [-1, -1, 0], [-EDGE, -MID, 0], [1, -MID, FLOOR]];
/** Up the second, from above the foot to the roof. */
export const UP2: readonly Point[] = [[-MID, 0.45, FLOOR], [-MID, -EDGE, 0], [-1, -1, 0], [-EDGE, -MID, 0], [EDGE, -MID, 0], [1, -1, 0], [MID, -EDGE, 0], [MID, 0.8, ROOF]];
/** Where men stand on the roof: off the stairs' opening, by the parapet first. */
export const ROOF_POSTS: readonly (readonly [number, number])[] = [[-1.15, -1.15], [-1.15, 1.15], [1.1, 1.2], [-1.15, 0], [0, 1.15], [0, 0.1]];

/** 7n: an engine on the roof: its middle, and how far out it reaches as it turns (below head height). */
export const ENGINE_AT: readonly [number, number] = [-0.8, 0.8];
export const ENGINE_R = 0.92;
/** The spots left on a roof with an engine: two for archers, then the crew's two. */
export const ENGINE_POSTS: readonly (readonly [number, number])[] = [[1.1, 1.2], [-1.15, -1.15], [0.4, 1.2], [0.32, -0.32]];
export const ENGINE_ARCHERS = 2;
/** What the general bumps into: a box round its frame. */
export const ENGINE_SOLID: Solid = { x0: ENGINE_AT[0] - 0.62, x1: ENGINE_AT[0] + 0.62, z0: ENGINE_AT[1] - 0.62, z1: ENGINE_AT[1] + 0.62, y0: ROOF, y1: ROOF + 1.5 };

/** A place men walk to or from: the door, a slot's doorway, or a spot on the roof (`engine`: one with an engine on it). */
export type Port = { at: 'door' | 'walk'; slot: number } | { at: 'roof'; x: number; z: number; engine?: boolean };

/** The way through the tower from one port to another, as points (heights are read off the floors on the way). In the plan's own turn. */
export function route(from: Port, to: Port): Point[] {
  const level = (p: Port): number => (p.at === 'door' ? 0 : p.at === 'walk' ? 1 : 2);
  const ends = (p: Port, other: number): Point[] => {
    // Off the roof's middle, unless he stands by the head of the stairs.
    if (p.at === 'roof' && p.engine) {
      // Between the engine and the rails, as far round as he has to go.
      const out: Point[] = [[p.x, p.z, ROOF]];
      if (p.x < 0) out.push([-0.85, -0.75, ROOF], [-0.42, -0.32, ROOF], [-0.1, -0.2, ROOF], [0.15, 0.05, ROOF]);
      if (p.z < 1) out.push([0.32, 0.36, ROOF], [0.4, 0.68, ROOF]);
      return out;
    }
    if (p.at === 'roof') return p.x > 0.9 ? [[p.x, p.z, ROOF]] : [[p.x, p.z, ROOF], [0.2, 0.5, ROOF]];
    const [x, z] = SLOTS[p.slot]!;
    const [ox, oz] = outOf(p.slot);
    const h = p.at === 'door' ? 0 : FLOOR;
    const inside: Point[] = [[x + ox * 0.3, z + oz * 0.3, h], [x - ox * 0.85, z - oz * 0.85, h]];
    // The two slots at the landing: round the end of the rail, unless he comes straight off the stairs.
    if (p.slot === 1 || p.slot === 2) return p.at === 'walk' && other === 0 ? inside : [...inside, [1.12, -0.25, h], [HUB[0], HUB[1], h]];
    return [...inside, [HUB[0], HUB[1], h]];
  };
  const a = level(from);
  const b = level(to);
  if (a > b) return route(to, from).reverse();
  const out: Point[] = [...ends(from, b)];
  if (a === 0 && b > 0) out.push(...UP1);
  if (a === 0 && b > 0 && !(b === 1 && 'slot' in to && (to.slot === 1 || to.slot === 2))) out.push([1.12, -0.25, FLOOR]);
  if (a < 2 && b === 2) out.push([HUB[0], HUB[1], FLOOR], ...UP2);
  return [...out, ...ends(to, a).reverse()];
}
