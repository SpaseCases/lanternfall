// 7d: lays the chosen squads along a line the player drags (or round a point they click) and
// gives each man's place as a dot. Pure: the dots come from the sim's own slotPos, so they are
// where the men will stand once the squads arrive and turn.

import { formation, slotPos } from '../sim/army.ts';
import { SOLDIER, type SquadType } from '../sim/config.ts';
import type { Command, Squad } from '../sim/types.ts';

/** What the layout needs of a squad. */
export interface LineSquad {
  id: number;
  type: SquadType;
  /** Men now. */
  n: number;
  ax: number;
  az: number;
  fx: number;
  fz: number;
  /** Its line width now (0: the type's usual). */
  cols: number;
}

/** Where one squad goes: banner (front rank's middle), facing, width. */
export interface LinePlace {
  squad: number;
  type: SquadType;
  n: number;
  x: number;
  z: number;
  fx: number;
  fz: number;
  cols: number;
}

/** Metres between two squads side by side. */
export const SQUAD_GAP = 1.6;
/** A drag shorter than this (m) is a click. */
export const MIN_LINE = 1.5;
/** How far (m) a line drawn over buildings steps back to find open ground for every man. */
export const STEP_BACK = 8;

export const lineSquad = (q: Squad, n: number): LineSquad => ({ id: q.id, type: q.type, n, ax: q.ax, az: q.az, fx: q.fx, fz: q.fz, cols: q.cols });

/**
 * The squads' places. A drag from a to b: the front ranks stand on the line, side by side in the
 * order they now stand along it (so their paths don't cross), each as wide as its share of the
 * line (by men × spacing), all facing across it, away from where they stand now (they march up to
 * the line and stop facing on). A click at a (b null, or a drag under MIN_LINE): they keep their
 * widths, side by side round the point, facing the way they walk to it (or as they face now when
 * they're already there). With `blocked` (is this spot a building a man can't stand on?), a line
 * drawn on a wall or a house steps back, away from its facing, until every man has open ground
 * (or as near as STEP_BACK allows): "behind the wall" even when drawn on it.
 */
export function layLine(squads: LineSquad[], a: [number, number], b: [number, number] | null, blocked?: (x: number, z: number) => boolean): LinePlace[] {
  const places = layFront(squads, a, b);
  if (!blocked || !places.length) return places;
  const fx = places[0]!.fx;
  const fz = places[0]!.fz;
  let best = places;
  let fewest = Infinity;
  for (let back = 0; back <= STEP_BACK; back += 0.5) {
    const moved = places.map((p) => ({ ...p, x: p.x - fx * back, z: p.z - fz * back }));
    const dots = lineDots(moved);
    let n = 0;
    for (let k = 0; k < dots.length; k += 2) if (blocked(dots[k]!, dots[k + 1]!)) n++;
    if (n < fewest) {
      fewest = n;
      best = moved;
    }
    if (n === 0) break;
  }
  return best;
}

function layFront(squads: LineSquad[], a: [number, number], b: [number, number] | null): LinePlace[] {
  const live = squads.filter((q) => q.n > 0);
  if (!live.length) return [];
  let cx = 0;
  let cz = 0;
  for (const q of live) {
    cx += q.ax;
    cz += q.az;
  }
  cx /= live.length;
  cz /= live.length;
  const len = b ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0;
  let dx: number;
  let dz: number;
  let mx: number;
  let mz: number;
  let fx: number;
  let fz: number;
  const drawn = b !== null && len >= MIN_LINE;
  if (drawn) {
    dx = (b[0] - a[0]) / len;
    dz = (b[1] - a[1]) / len;
    mx = (a[0] + b[0]) / 2;
    mz = (a[1] + b[1]) / 2;
    // Facing is across the line: (dz, -dx) faces away from the camera for a left-to-right drag.
    fx = dz;
    fz = -dx;
    // Away from where the squads stand now; when they stand on the line, by the drag's direction.
    const side = (cx - mx) * fx + (cz - mz) * fz;
    if (side > 1) {
      fx = -fx;
      fz = -fz;
    }
  } else {
    mx = a[0];
    mz = a[1];
    const wx = mx - cx;
    const wz = mz - cz;
    const w = Math.hypot(wx, wz);
    if (w > 3) {
      fx = wx / w;
      fz = wz / w;
    } else {
      const d = Math.hypot(live[0]!.fx, live[0]!.fz) || 1;
      fx = live[0]!.fx / d;
      fz = live[0]!.fz / d;
    }
    // Along the line is to the right of the facing.
    dx = -fz;
    dz = fx;
  }
  const along = (q: LineSquad): number => (q.ax - mx) * dx + (q.az - mz) * dz;
  const order = [...live].sort((p, q) => along(p) - along(q) || p.id - q.id);
  const gap = (q: LineSquad): number => SOLDIER[q.type].gap;
  let widths: number[];
  if (drawn) {
    const room = Math.max(0, len - SQUAD_GAP * (order.length - 1));
    const weight = order.reduce((t, q) => t + q.n * gap(q), 0);
    widths = order.map((q) => formation(q.type, q.n, Math.floor((room * q.n * gap(q)) / weight / gap(q) + 1e-6) + 1).cols);
  } else widths = order.map((q) => formation(q.type, q.n, q.cols).cols);
  const spans = order.map((q, i) => (widths[i]! - 1) * gap(q));
  const total = spans.reduce((t, w) => t + w, 0) + SQUAD_GAP * (order.length - 1);
  let at = -total / 2;
  return order.map((q, i) => {
    const mid = at + spans[i]! / 2;
    at += spans[i]! + SQUAD_GAP;
    return { squad: q.id, type: q.type, n: q.n, x: mx + dx * mid, z: mz + dz * mid, fx, fz, cols: widths[i]! };
  });
}

/** Every man's place, as [x0, z0, x1, z1, ...] (from the sim's slotPos). */
export function lineDots(places: LinePlace[]): number[] {
  const out: number[] = [];
  for (const p of places) {
    const q = { order: 'move', posts: [], state: 'ready', type: p.type, cols: p.cols, ax: p.x, az: p.z, fx: p.fx, fz: p.fz } as unknown as Squad;
    for (let k = 0; k < p.n; k++) out.push(...slotPos(q, p.n, k));
  }
  return out;
}

/** The move orders; squads sent together share a group (the first one's id, sent first). */
export function lineCommands(places: LinePlace[]): Command[] {
  const group = places.length > 1 ? places[0]!.squad : 0;
  return places.map((p) => ({ t: 'order', squad: p.squad, order: 'move', x: p.x, z: p.z, fx: p.fx, fz: p.fz, cols: p.cols, group }));
}
