// The player's building commands: place, drag a wall line, demolish.
// M5: a placed building is a site until builders finish it (src/sim/economy.ts). Its cost is
// paid when it's placed; the trees under it are cleared and their wood goes to the stores.
// Quarries must touch stone and mines ore; nothing else but walls and gates goes on a deposit.

import { grandOf } from './grand.ts';
import { refundEngine } from './engines.ts';
import { BUILDINGS, LIGHT, REFUND, ROAD, ROADLESS, STONE_GRADE, type BuildableKind, type Crop, type Grazer } from './config.ts';
import { addToStores } from './stores.ts';
import { bushesNear } from './berries.ts';
import { herdsNear, jettyTurn } from './wildlife.ts';
import { dragYard, isLaid, isYard, removeYard, yardAt, YARD_SAY } from './yards.ts';
import { dragField, fieldAt, fieldPrice, FIELD_SAY, isField, removeField, starterField, tilesOf } from './fields.ts';
import { dragPasture, isPasture, PASTURE_SAY, pastureAt, pasturePrice, pasturesOf, removePasture } from './pastures.ts';
import { buildingAt, inGrid, lampAt, tileIndex } from './grid.ts';
import { plantInReach } from './forester.ts';
import { clearUnder, depositUnder, digTiles } from './nodes.ts';
import { ruinAt } from './repairs.ts';
import { nextStep, stepsPrice } from './upgrades.ts';
import { besideRoad, isRoad, layRoad, removeRoad } from './roads.ts';
import { besideJoined, doorTurn, missingPiece, roadWay, type Way } from './roadWay.ts';
import { laddersAt, planAt } from './stairs.ts';
import { addBuilding, emit, removeBuilding } from './state.ts';
import type { SimState } from './types.ts';
import { LAND_SAY, type LandProblem } from './landWords.ts';
import { gateGround, landProblem, onPlaced } from './territory.ts';
import { toStone, wallSteps, type WallStep } from './walls.ts';
import { clearWalk } from './walks.ts';
import { costOf, lockedBy, lockedSay, stoneLocked } from './seat.ts';

export type BuildProblem = 'outside' | 'blocked' | 'locked' | 'hasOne' | 'wood' | 'stone' | 'deposit' | 'noStone' | 'noOre' | 'noPlant' | 'noRoad' | 'looseRoad' | 'onRoad' | 'onLog' | 'crowded' | 'noDoor' | 'noLadder' | 'yard' | 'field' | 'pasture' | 'noBerries' | 'noDeer' | 'noWater' | Exclude<LandProblem, null> | null;

/** Does this kind need a road that reaches the main building? (Scripted test towns, territory off, don't ask.) */
const asksRoad = (s: SimState, kind: BuildableKind): boolean => s.territory && !ROADLESS.has(kind);

/** Is a road all that's wrong? */
export const lacksRoad = (p: BuildProblem): boolean => p === 'noRoad' || p === 'looseRoad';

/** Why a building can't go at (x, y), or null if it can. Gates and (7c round 3) towers may replace a wall segment. */
export function buildProblem(s: SimState, kind: BuildableKind, x: number, y: number): BuildProblem {
  const def = BUILDINGS[kind];
  for (let dy = 0; dy < def.size; dy++) {
    for (let dx = 0; dx < def.size; dx++) {
      if (!inGrid(x + dx, y + dy)) return 'outside';
      const id = s.grid[tileIndex(x + dx, y + dy)]!;
      if (isField(s, tileIndex(x + dx, y + dy))) return 'field'; // 9b
      if (isYard(s, tileIndex(x + dx, y + dy))) return 'yard'; // 9m
      if (isPasture(s, tileIndex(x + dx, y + dy))) return 'pasture'; // 9p
      if (kind !== 'wall' && kind !== 'gate' && isRoad(s, tileIndex(x + dx, y + dy))) return 'onRoad'; // 17
      // 7i: a lamp post gives way to anything but another lamp.
      if ((kind === 'stairtower' || kind === 'enginetower') && id) {
        // 7m, 7n: it takes the place of the stone wall's segments under it.
        const w = buildingAt(s, x + dx, y + dy);
        if (w?.kind === 'wall') {
          if (w.grade !== 1) return 'onLog';
          continue;
        }
      }
      if (id && !((kind === 'gate' || kind === 'tower') && buildingAt(s, x, y)?.kind === 'wall') && !(kind !== 'lamp' && lampAt(s, x + dx, y + dy))) return 'blocked';
    }
  }
  // 7f: the main building's level unlocks buildings.
  if (lockedBy(s, kind) !== null) return 'locked';
  if ((kind === 'market' || kind === 'tradepost') && s.buildings.some((b) => b.kind === kind)) return 'hasOne'; // 9f
  const land = landProblem(s, kind, x, y);
  if (land) return land;
  if (kind === 'quarry' && digTiles(s, 'stone', x, y, def.size).length === 0) return 'noStone';
  if (kind === 'mine' && digTiles(s, 'seam', x, y, def.size).length === 0) return 'noOre';
  if (kind === 'gatherer' && !bushesNear(s, x, y).length) return 'noBerries';
  if (kind === 'hunter' && !herdsNear(s, x, y).length) return 'noDeer'; // 9d
  if (kind === 'fisher' && jettyTurn(s, x, y) < 0) return 'noWater';
  if (kind === 'forester' && !plantInReach(s, x, y)) return 'noPlant';
  if (kind === 'stairtower' || kind === 'enginetower') {
    for (let k = 0; k < 4; k++) if (!s.grid[tileIndex(x + (k & 1), y + (k >> 1))] && depositUnder(s, x + (k & 1), y + (k >> 1), 1)) return 'deposit';
    const plan = planAt(s, x, y);
    if (kind === 'enginetower') {
      if (!laddersAt(s, x, y).length) return 'noLadder';
    } else if (plan.crowded) return 'crowded';
    else if (plan.door < 0) return 'noDoor';
  } else if (kind !== 'quarry' && kind !== 'mine' && kind !== 'wall' && kind !== 'gate' && !(kind === 'tower' && buildingAt(s, x, y)?.kind === 'wall') && depositUnder(s, x, y, def.size)) return 'deposit';
  const cost = costOf(s, kind, x, y);
  if (s.wood < cost.wood) return 'wood';
  if (s.stone < cost.stone) return 'stone';
  // Last, so that these two mean a road is all it lacks (the bot lays one and builds). 17: a short missing piece it lays itself.
  if (asksRoad(s, kind) && !besideJoined(s, x, y, def.size) && !missingPiece(s, x, y, def.size)) return besideRoad(s, x, y, def.size) ? 'looseRoad' : 'noRoad';
  return null;
}

export const PROBLEM_SAY: Record<Exclude<BuildProblem, null>, string> = {
  outside: 'That is outside the valley.',
  blocked: 'Something is already there.',
  locked: 'Your main building is too low for that: raise it first.',
  wood: 'Not enough wood.',
  stone: 'Not enough stone.',
  deposit: 'A stone or ore deposit is there: only a quarry or a mine can go on it.',
  noStone: 'A quarry has to be on or beside a stone deposit.',
  noOre: 'A mine has to be on or beside a seam of ore or coal.',
  field: 'A field is there: take it up first.',
  yard: 'A graveyard is there.',
  pasture: 'A pasture is there: take it up first.',
  noBerries: 'No berry bushes are in reach here: they grow at the edge of the woods.',
  noDeer: 'No herd of deer is in reach here: they live in the woods.',
  noWater: 'A fishing hut has to stand right on the bank of a river or a pond, with deep water before it.',
  noPlant: 'No ground of yours in its reach can grow a tree.',
  hasOne: 'The town has one already, and needs no more.',
  noRoad: `It needs a road to your main building, and there is none within ${ROAD.ownPiece} tiles: lay one closer first (gravel is free).`,
  looseRoad: 'The road here does not reach your main building: join them up first (gravel is free).',
  onRoad: 'A road is there: only walls and gates go over one.',
  onLog: 'That tower goes on a stone wall: turn these logs to stone first.',
  crowded: 'Too many walls meet there: the stairs need one corner clear of them.',
  noDoor: 'The tower would have no door: leave open ground on one side.',
  noLadder: 'Its crew could not get up: leave open ground on one side for a ladder.',
  ...LAND_SAY,
};

/** Places a building and pays for it. `again` (7p): it goes up where it stood, whatever has become of its road. */
export function build(s: SimState, kind: BuildableKind, x: number, y: number, turn?: number, again = false): boolean {
  const problem = buildProblem(s, kind, x, y);
  if (problem && !(again && lacksRoad(problem))) {
    const need = lockedBy(s, kind);
    emit(s, 'denied', problem === 'locked' && need !== null ? lockedSay(kind, need) : PROBLEM_SAY[problem]);
    return false;
  }
  // 7i: a tower clipped onto a wall keeps that wall's brazier.
  let brazier = false;
  if (kind === 'gate' || kind === 'tower') {
    // It takes the wall segment's place (a tower clipped onto a wall: 7c round 3).
    const old = buildingAt(s, x, y);
    if (old) {
      brazier = kind === 'tower' && old.brazier;
      removeBuilding(s, old);
    }
  }
  if (kind === 'stairtower' || kind === 'enginetower') {
    turn = kind === 'stairtower' ? planAt(s, x, y).turn : 0;
    for (let k = 0; k < 4; k++) {
      const old = buildingAt(s, x + (k & 1), y + (k >> 1));
      if (old?.kind !== 'wall') continue;
      // Its brazier comes off with it; men on that stretch climb down before the masons start.
      if (old.brazier) {
        s.wood += LIGHT.brazier.wood;
        s.stone += LIGHT.brazier.stone;
      }
      clearWalk(s, tileIndex(old.x, old.y));
      removeBuilding(s, old);
    }
  }
  // 7i: lamp posts under it give way (the villagers put them up again elsewhere).
  if (kind !== 'lamp') {
    const size = BUILDINGS[kind].size;
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) {
      const l = lampAt(s, x + dx, y + dy);
      if (l) removeBuilding(s, l);
    }
  }
  // 17: its door faces the road unless the player turned it, and it lays the piece of road it lacks.
  if (!ROADLESS.has(kind)) {
    const size = BUILDINGS[kind].size;
    if (kind !== 'fisher') turn ??= doorTurn(s, x, y, size);
    if (!again && asksRoad(s, kind) && !besideJoined(s, x, y, size)) layRoad(s, missingPiece(s, x, y, size)!.lay);
  }
  if (kind === 'fisher') turn = jettyTurn(s, x, y, turn); // 9d: its jetty over the water
  const cost = costOf(s, kind, x, y);
  s.wood -= cost.wood;
  s.stone -= cost.stone;
  const b = addBuilding(s, kind, x, y, false, turn);
  b.brazier = brazier;
  addToStores(s, 'wood', clearUnder(s, b));
  onPlaced(s, b);
  if (kind === 'farm') starterField(s, b); // 9b
  return true;
}

/**
 * 7c: what a wall drag of `grade` (0 a palisade, 1 stone) would do, tile by tile: walls on free
 * tiles (walls may cross deposits), a gate where it crosses a road, and with stone, upgrades of the
 * palisades it passes over. The ghost and buildWall both read it.
 */
export function wallPlan(s: SimState, x0: number, y0: number, x1: number, y1: number, grade = 0): WallStep[] {
  return wallSteps(s, x0, y0, x1, y1, grade, (x, y, kind) => !isLaid(s, tileIndex(x, y)) && !landProblem(s, kind, x, y));
}

/** What one step of a wall drag costs. */
export function stepCost(step: WallStep, grade: number): { wood: number; stone: number } {
  if (step.what === 'gate') return { wood: BUILDINGS.gate.wood, stone: 0 };
  if (step.what === 'upgrade' || grade === 1) return { wood: 0, stone: STONE_GRADE.wall.stone };
  return { wood: BUILDINGS.wall.wood, stone: 0 };
}

/**
 * Fills a dragged line, as far as the wood and stone go. A crossing the gate can't be paid for
 * gets a wall instead (so the line still closes). Returns how many tiles were built or upgraded.
 */
export function buildWall(s: SimState, x0: number, y0: number, x1: number, y1: number, grade = 0): number {
  const g = grade === 1 ? 1 : 0;
  if (g === 1 && stoneLocked(s)) {
    emit(s, 'denied', 'Stone walls need a hall: raise your camp first.');
    return 0;
  }
  const plan = wallPlan(s, x0, y0, x1, y1, g);
  let placed = 0;
  let short = false;
  for (const step of plan) {
    let cost = stepCost(step, g);
    if (step.what === 'gate' && lockedBy(s, 'gate') !== null) {
      step.what = 'wall';
      cost = stepCost(step, g);
    } else if (step.what === 'gate' && s.wood < cost.wood) {
      step.what = 'wall';
      cost = stepCost(step, g);
      emit(s, 'denied', 'Not enough wood for a gate where the wall crosses the road: it is wall there.');
    }
    if (s.wood < cost.wood || s.stone < cost.stone) {
      short = true;
      break;
    }
    s.wood -= cost.wood;
    s.stone -= cost.stone;
    if (step.what === 'upgrade') {
      toStone(buildingAt(s, step.x, step.y)!, false);
      s.walkRev++;
    } else {
      const lamp = lampAt(s, step.x, step.y);
      if (lamp) removeBuilding(s, lamp);
      const b = addBuilding(s, step.what, step.x, step.y);
      if (g === 1 && step.what === 'wall') toStone(b, true);
      addToStores(s, 'wood', clearUnder(s, b));
    }
    placed++;
  }
  if (short) emit(s, 'denied', `${g === 1 ? 'Stone' : 'Wood'} ran out: ${placed} of ${plan.length} wall tiles built.`);
  return placed;
}

/** 17: what a road between two clicks would do (its gates too), or null: no way there. The ghost and the command both read it. */
export function roadTrip(s: SimState, x0: number, y0: number, x1: number, y1: number, cobble = false): Way | null {
  const gates = lockedBy(s, 'gate') === null;
  return roadWay(s, x0, y0, x1, y1, cobble, (x, y) => gates && gateGround(s, x, y));
}

export const ROAD_SAY = {
  noWay: 'No way for a road there: water, cliffs or buildings are in between. Try a nearer spot.',
  wood: 'Not enough wood for a gate where the road crosses the wall: it stops there.',
};

/**
 * The road command: the shortest way between two tiles. Each wall it goes through becomes a gate
 * (paid for), and it goes as far as the wood for those and the stone for cobbles last.
 */
export function buildRoadAcross(s: SimState, x0: number, y0: number, x1: number, y1: number, cobble = false): number {
  const way = roadTrip(s, x0, y0, x1, y1, cobble);
  if (!way) {
    emit(s, 'denied', ROAD_SAY.noWay);
    return 0;
  }
  if (way.short === 'wood') emit(s, 'denied', ROAD_SAY.wood);
  else if (way.short) emit(s, 'denied', way.lay.length ? `Stone ran out: ${way.lay.length} of ${way.want} tiles paved.` : `Not enough stone: cobblestone takes ${ROAD.cobbleStone} stone a tile.`);
  let gates = 0;
  for (const [x, y] of way.gates) if (build(s, 'gate', x, y)) gates++;
  return layRoad(s, way.lay, cobble) + gates;
}


/** 9m: the 'yard' command. */
export const layYard = (s: SimState, x0: number, y0: number, x1: number, y1: number): boolean => dragYard(s, x0, y0, x1, y1, (p) => ({ ...LAND_SAY, ...YARD_SAY })[p]) !== null;
/** 9p: the 'pasture' command. */
export const layPasture = (s: SimState, x0: number, y0: number, x1: number, y1: number, animal: Grazer): boolean => dragPasture(s, x0, y0, x1, y1, animal, (p) => ({ ...LAND_SAY, ...PASTURE_SAY })[p]) !== null;
/** 9b: the 'field' command. */
export const layField = (s: SimState, x0: number, y0: number, x1: number, y1: number, crop: Crop): boolean =>
  dragField(s, x0, y0, x1, y1, crop, (p) => ({ ...LAND_SAY, ...FIELD_SAY })[p]) !== null;

/** Demolish: a finished building gives half its cost back; a site that isn't finished gives it all. */
export function demolish(s: SimState, x: number, y: number): boolean {
  const b = buildingAt(s, x, y);
  // No building here: take up a road tile, if there is one.
  if (!b) {
    if (!inGrid(x, y)) return false;
    const f = fieldAt(s, tileIndex(x, y));
    if (f) return removeField(s, f), true;
    const p = pastureAt(s, tileIndex(x, y)); // 9p
    if (p) return removePasture(s, p), true;
    const g = yardAt(s, tileIndex(x, y)); // 9m
    if (g) return removeYard(s, g);
    // 7p: rubble is cleared away for nothing.
    const r = ruinAt(s, x, y);
    if (!r) return removeRoad(s, tileIndex(x, y));
    s.ruins = s.ruins.filter((o) => o !== r);
    s.gridRev++;
    if (r.kind === 'gate') closeRoad(s, r.x, r.y);
    return true;
  }
  if (b.kind === 'keep') return false;
  const def = BUILDINGS[b.kind];
  // 9c: a grand church or inn gives back both its prices (one still building: all of the second).
  const grand = grandOf(b);
  const back = b.work > 0 && !grand ? 1 : REFUND;
  if (grand) (s.wood += Math.floor(grand.wood * (b.work > 0 ? 1 : REFUND))), (s.stone += Math.floor(grand.stone * (b.work > 0 ? 1 : REFUND)));
  s.wood += Math.floor(def.wood * back);
  s.stone += Math.floor(def.stone * back);
  // 9g: its upgrades too, and all of one still being built.
  const more = stepsPrice(b);
  const next = b.up > 0 ? nextStep(b) : null;
  s.wood += Math.floor(more.wood * back) + (next?.wood ?? 0);
  s.stone += Math.floor(more.stone * back) + (next?.stone ?? 0);
  if (b.kind === 'farm') s.wood += Math.floor(fieldPrice(tilesOf(s, b.id)) * REFUND);
  if (b.kind === 'byre') for (const p of pasturesOf(s, b.id)) s.wood += Math.floor(pasturePrice(p) * REFUND); // 9p
  // 7c: a stone wall or gatehouse gives back its stone too (an upgrade still building: all of it).
  if (b.grade === 1 && (b.kind === 'wall' || b.kind === 'gate')) s.stone += Math.floor(STONE_GRADE[b.kind].stone * back);

  refundEngine(s, b);
  removeBuilding(s, b);
  if (b.kind === 'gate') closeRoad(s, b.x, b.y);
  return true;
}

/** 17: the road goes on where a gate it went through was taken away, so that doesn't cut it. */
function closeRoad(s: SimState, x: number, y: number): void {
  const at = (tx: number, ty: number): boolean => inGrid(tx, ty) && isRoad(s, tileIndex(tx, ty));
  if ((at(x - 1, y) && at(x + 1, y)) || (at(x, y - 1) && at(x, y + 1))) layRoad(s, [[x, y]]);
}
