// 7c: walls and gates (owner, 2026-12-19: "Go with all four").
// - Two grades: a log palisade or timber gate (grade 0, the BUILDINGS row) and stone (grade 1,
//   STONE_GRADE): a stone wall dragged out new, or any palisade or gate upgraded in place.
// - Gates stand open in peace and shut by themselves when raiders come near (GATE); an open gate
//   lets anyone through, raiders too. The player can hold one open or shut.
// - A road dragged across a wall leaves a gate there, and a wall dragged across a road leaves a
//   gate where they cross, each paying the gate's cost (with too little wood it stays wall).

import { BUILDINGS, GATE, GRID, STONE_GRADE, TICK_HZ, UPGRADES } from './config.ts';
import { buildingAt, buildingCentre, inGrid, lineTiles, tileIndex, tileOfMetres } from './grid.ts';
import { roadMask } from './roads.ts';
import { emit } from './state.ts';
import type { Building, SimState } from './types.ts';
import { enlarge, grandOf, canGrow } from './grand.ts';
import { seatHp, stoneLocked } from './seat.ts';
import { buildUp, stepOf } from './upgrades.ts';

/** A building's full hp: its BUILDINGS row, or the stone grade's for a stone wall or gatehouse. */
export function maxHp(b: Building): number {
  if (b.kind === 'keep') return seatHp(b); // 7f: by the main building's level
  return b.grade === 1 && (b.kind === 'wall' || b.kind === 'gate') ? STONE_GRADE[b.kind].hp : (grandOf(b)?.hp ?? stepOf(b)?.hp ?? BUILDINGS[b.kind].hp);
}

/** A gate standing open: raiders, rams and everyone else walk through it. */
export function isOpenGate(b: Building | null | undefined): boolean {
  return !!b && b.kind === 'gate' && b.open;
}

/**
 * Makes a wall or gate stone. A new one (`fresh`) starts as a stone site at full hp; an upgrade
 * keeps its damage, gains the difference in hp, and goes back to the builders for the stone
 * grade's build time (it keeps standing and blocking meanwhile).
 */
export function toStone(b: Building, fresh: boolean): void {
  if (b.kind !== 'wall' && b.kind !== 'gate') return;
  const old = maxHp(b);
  const spec = STONE_GRADE[b.kind];
  b.grade = 1;
  if (fresh) {
    b.hp = spec.hp;
    b.pathHp = spec.hp;
    b.work = Math.max(1, Math.round(spec.build * TICK_HZ));
  } else {
    b.hp += spec.hp - old;
    b.work += Math.max(1, Math.round(spec.build * TICK_HZ));
  }
}

export type UpgradeProblem = 'notWall' | 'stoneAlready' | 'locked' | 'stone' | null;

export const UPGRADE_SAY: Record<Exclude<UpgradeProblem, null>, string> = {
  notWall: 'Only a wall or a gate can be built up in stone.',
  stoneAlready: 'That is stone already.',
  locked: 'Stone walls and gatehouses need a hall: raise your camp first.',
  stone: 'Not enough stone.',
};

/** Why the wall or gate at (x, y) can't be upgraded to stone, or null if it can. */
export function upgradeProblem(s: SimState, x: number, y: number, stone = s.stone): UpgradeProblem {
  const b = buildingAt(s, x, y);
  if (!b || (b.kind !== 'wall' && b.kind !== 'gate')) return 'notWall';
  if (b.grade === 1) return 'stoneAlready';
  if (stoneLocked(s)) return 'locked';
  if (stone < STONE_GRADE[b.kind].stone) return 'stone';
  return null;
}

/** The 'upgrade' command: a palisade to a stone wall, a timber gate to a gatehouse; 9c: a church or tavern to the grand one; 9g: a house, workshop, storehouse, barracks or tower a step up. */
export function upgrade(s: SimState, x: number, y: number): boolean {
  const at = buildingAt(s, x, y);
  if (at && canGrow(at.kind)) return enlarge(s, x, y);
  if (at && UPGRADES[at.kind]) return buildUp(s, at);
  const problem = upgradeProblem(s, x, y);
  if (problem) {
    emit(s, 'denied', UPGRADE_SAY[problem]);
    return false;
  }
  const b = buildingAt(s, x, y)!;
  s.stone -= STONE_GRADE[b.kind as 'wall' | 'gate'].stone;
  toStone(b, false);
  s.walkRev++;
  return true;
}

/** The 'gate' command: hold a gate open (1), shut (2), or let it open and shut by itself (0). */
export function setGateHold(s: SimState, id: number, hold: number): boolean {
  const b = s.buildings.find((o) => o.id === id);
  if (!b || b.kind !== 'gate') return false;
  b.hold = hold === 1 || hold === 2 ? hold : 0;
  return true;
}

function setOpen(s: SimState, b: Building, open: boolean): void {
  if (b.open === open) return;
  b.open = open;
  // Paths through it change: every field is re-costed, and the town is drawn again.
  s.gridRev++;
}

/**
 * Opens and shuts gates (every GATE.every ticks). A site, or a gate held shut, is shut; a gate held
 * open is open; otherwise it shuts when a raider or ram is within GATE.shut metres and opens again
 * once none is within GATE.open. It never shuts on a raider standing in its tile.
 */
export function stepGates(s: SimState): void {
  if (s.tick % GATE.every !== 0) return;
  let gates = 0;
  for (const b of s.buildings) if (b.kind === 'gate') gates++;
  if (!gates) return;
  const shut2 = GATE.shut * GATE.shut;
  const open2 = GATE.open * GATE.open;
  for (const b of s.buildings) {
    if (b.kind !== 'gate') continue;
    const c = buildingCentre(b);
    const t = tileIndex(b.x, b.y);
    let near = Infinity;
    let inside = false;
    for (const u of s.units) {
      if ((u.kind !== 'raider' && u.kind !== 'ram') || u.hp <= 0) continue;
      const d2 = (u.x - c.x) ** 2 + (u.z - c.z) ** 2;
      if (d2 < near) near = d2;
      if (tileIndex(tileOfMetres(u.x), tileOfMetres(u.z)) === t) inside = true;
    }
    let want: boolean;
    if (b.work > 0 || b.hold === 2) want = false;
    else if (b.hold === 1) want = true;
    else want = b.open ? near >= shut2 : near >= open2;
    if (!want && inside) want = b.open; // never shut on a raider in the gateway
    setOpen(s, b, want);
  }
}

const DEFENCE = new Set(['wall', 'gate', 'tower', 'stairtower', 'enginetower']);

/** One tile of a wall drag: a new wall, a gate where it crosses a road, or a palisade to upgrade. */
export interface WallStep {
  x: number;
  y: number;
  what: 'wall' | 'gate' | 'upgrade';
}

/**
 * Is road tile (x, y) one that a wall along `line` crosses (a road leaves it to a side the line
 * doesn't run along), rather than a road the wall is laid over lengthwise?
 */
function roadCrossed(mask: Uint8Array, onLine: Set<number>, x: number, y: number): boolean {
  if (!mask[tileIndex(x, y)]) return false;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const nx = x + dx;
    const ny = y + dy;
    if (!inGrid(nx, ny)) continue;
    const n = tileIndex(nx, ny);
    if (mask[n] && !onLine.has(n)) return true;
  }
  return false;
}

/**
 * The steps a wall drag of `grade` would take (before money): free tiles get a wall (or a gate
 * where the line crosses a road), and a stone drag also upgrades the palisades it passes over.
 * `ok(x, y, kind)` filters the free tiles (land rules, from build.ts); 7e: where a gate isn't
 * allowed (a creek) the line takes a wall instead.
 */
export function wallSteps(s: SimState, x0: number, y0: number, x1: number, y1: number, grade: number, ok: (x: number, y: number, kind: 'wall' | 'gate') => boolean): WallStep[] {
  const line = lineTiles(x0, y0, x1, y1).filter(([x, y]) => inGrid(x, y));
  const onLine = new Set(line.map(([x, y]) => tileIndex(x, y)));
  const mask = roadMask(s);
  const out: WallStep[] = [];
  for (const [x, y] of line) {
    const id = s.grid[tileIndex(x, y)]!;
    const b = id ? buildingAt(s, x, y) : null;
    // 7i: a lamp post gives way to the wall.
    if (id && b?.kind !== 'lamp') {
      if (grade === 1 && b && b.kind === 'wall' && b.grade === 0) out.push({ x, y, what: 'upgrade' });
      continue;
    }
    if (!ok(x, y, 'wall')) continue;
    out.push({ x, y, what: roadCrossed(mask, onLine, x, y) && ok(x, y, 'gate') ? 'gate' : 'wall' });
  }
  return out;
}

/**
 * The wall tiles a road drag along `line` crosses (not runs along): each becomes a gate. A tile
 * counts when the line comes from and goes on to tiles that aren't wall, gate or tower, so the
 * line's own ends never make one. `ok(x, y)` says where a gate may stand (7e: not on a creek).
 */
export function roadGateTiles(s: SimState, x0: number, y0: number, x1: number, y1: number, ok: (x: number, y: number) => boolean = () => true): Array<[number, number]> {
  const line = lineTiles(x0, y0, x1, y1);
  const defence = (x: number, y: number): boolean => {
    if (!inGrid(x, y)) return false;
    const b = buildingAt(s, x, y);
    return !!b && DEFENCE.has(b.kind);
  };
  const out: Array<[number, number]> = [];
  for (let i = 1; i < line.length - 1; i++) {
    const [x, y] = line[i]!;
    const b = inGrid(x, y) ? buildingAt(s, x, y) : null;
    if (!b || b.kind !== 'wall' || !ok(x, y)) continue;
    const [px, py] = line[i - 1]!;
    const [nx, ny] = line[i + 1]!;
    if (!defence(px, py) && !defence(nx, ny)) out.push([x, y]);
  }
  return out;
}

/** Every gate's tile, for tests and tools. */
export function gateTiles(s: SimState): number[] {
  return s.buildings.filter((b) => b.kind === 'gate').map((b) => b.y * GRID + b.x);
}
