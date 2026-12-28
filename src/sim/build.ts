// The player's building commands: place, drag a wall line, demolish.
// M5: a placed building is a site until builders finish it (src/sim/economy.ts). Its cost is
// paid when it's placed; the trees under it are cleared and their wood goes to the stores.
// 18: the player's sites (`placeSite`, `placeWall`) wait in line when the stores are short or others wait
// already (waiting.ts); `payLine` pays for the front one. `build` and `buildWall` build at once or not at all.
// Quarries must touch stone and mines ore; nothing else but walls and gates goes on a deposit.

import { grandOf } from './grand.ts';
import { engineRefund } from './engines.ts';
import { BUILDINGS, GRID, LIGHT, REFUND, ROAD, ROADLESS, STONE_GRADE, type BuildableKind, type Crop, type Grazer, type Resource } from './config.ts';
import { addToStores, capacity } from './stores.ts';
import { bushesNear } from './berries.ts';
import { herdsNear, jettyTurn } from './wildlife.ts';
import { dragYard, isLaid, isYard, removeYard, yardAt, YARD_SAY } from './yards.ts';
import { dragField, fieldAt, fieldPrice, FIELD_SAY, isField, removeField, starterField, tilesOf } from './fields.ts';
import { dragPasture, isPasture, PASTURE_SAY, pastureAt, pastureRefund, pasturesOf, removePasture } from './pastures.ts';
import { buildingAt, inGrid, lampAt, tileIndex } from './grid.ts';
import { plantInReach } from './forester.ts';
import { clearUnder, depositUnder, digTiles } from './nodes.ts';
import { ruinAt } from './repairs.ts';
import { retarget } from './raiderTactics.ts';
import { nextStep, stepsPrice } from './upgrades.ts';
import { besideRoad, isRoad, layRoad, removeRoad, roadMask } from './roads.ts';
import { besideJoined, doorTurn, missingPiece, roadWay, type Way } from './roadWay.ts';
import { laddersAt, planAt } from './stairs.ts';
import { addBuilding, emit, removeBuilding } from './state.ts';
import type { Building, SimState, Waiting } from './types.ts';
import { LAND_SAY, type LandProblem } from './landWords.ts';
import { gateGround, landProblem, onPlaced, regionAt } from './territory.ts';
import { isKept, joinLine, keptFrom, leaveLine, waitingAt } from './waiting.ts';
import { roadCrossed, toStone, wallSteps, type WallStep } from './walls.ts';
import { clearWalk } from './walks.ts';
import { costOf, lockedBy, lockedSay, stoneLocked } from './seat.ts';

export type BuildProblem = 'outside' | 'blocked' | 'locked' | 'hasOne' | 'wood' | 'stone' | 'deposit' | 'noStone' | 'noOre' | 'noPlant' | 'noRoad' | 'looseRoad' | 'onRoad' | 'onLog' | 'crowded' | 'noDoor' | 'noLadder' | 'yard' | 'field' | 'pasture' | 'noBerries' | 'noDeer' | 'noWater' | 'waits' | Exclude<LandProblem, null> | null;

/** Does this kind need a road that reaches the main building? (Scripted test towns, territory off, don't ask.) */
const asksRoad = (s: SimState, kind: BuildableKind): boolean => s.territory && !ROADLESS.has(kind);

/** Is a road all that's wrong? */
export const lacksRoad = (p: BuildProblem): boolean => p === 'noRoad' || p === 'looseRoad';

/** What's wrong with the ground at (x, y) for a building, whatever it costs and whatever road it has. */
function groundProblem(s: SimState, kind: BuildableKind, x: number, y: number): BuildProblem {
  const def = BUILDINGS[kind];
  for (let dy = 0; dy < def.size; dy++) {
    for (let dx = 0; dx < def.size; dx++) {
      if (!inGrid(x + dx, y + dy)) return 'outside';
      if (keptFrom(s, kind, tileIndex(x + dx, y + dy))) return 'waits'; // 18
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
  if ((kind === 'market' || kind === 'tradepost') && (s.buildings.some((b) => b.kind === kind) || s.waiting.some((w) => w.kind === kind))) return 'hasOne'; // 9f
  const land = landProblem(s, kind, x, y);
  if (land) return land;
  if (kind === 'outpost' && s.territory && s.waiting.some((w) => w.kind === 'outpost' && regionAt(s, w.x, w.y) === regionAt(s, x, y))) return 'pending'; // 18: one is on its way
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
  return null;
}

/** What the stores are short of for it now. */
function costProblem(s: SimState, kind: BuildableKind, x: number, y: number): 'wood' | 'stone' | null {
  const cost = costOf(s, kind, x, y);
  return s.wood < cost.wood ? 'wood' : s.stone < cost.stone ? 'stone' : null;
}

/** 17: a short missing piece of road it lays itself. */
function roadProblem(s: SimState, kind: BuildableKind, x: number, y: number): BuildProblem {
  const size = BUILDINGS[kind].size;
  if (!asksRoad(s, kind) || besideJoined(s, x, y, size) || missingPiece(s, x, y, size)) return null;
  return besideRoad(s, x, y, size) ? 'looseRoad' : 'noRoad';
}

/**
 * Why a building can't go up at (x, y) now, or null if it can. Gates and (7c round 3) towers may replace a wall
 * segment. The road comes last, so that its two problems mean a road is all it lacks (the bot lays one and builds).
 */
export const buildProblem = (s: SimState, kind: BuildableKind, x: number, y: number): BuildProblem =>
  groundProblem(s, kind, x, y) ?? costProblem(s, kind, x, y) ?? roadProblem(s, kind, x, y);

/** 18: why the player can't place it at (x, y), or null: what it costs doesn't matter, as it can wait. */
export const siteProblem = (s: SimState, kind: BuildableKind, x: number, y: number): BuildProblem => groundProblem(s, kind, x, y) ?? roadProblem(s, kind, x, y);

/** 18: why a site placed now would wait: others wait before it, or the stores are short; null if it's paid for at once. */
export const mustWait = (s: SimState, kind: BuildableKind, x: number, y: number): 'line' | 'wood' | 'stone' | null => (s.waiting.length ? 'line' : costProblem(s, kind, x, y));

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
  waits: 'A site waiting its turn has that ground: demolish it there to take it out of the line.',
  onLog: 'That tower goes on a stone wall: turn these logs to stone first.',
  crowded: 'Too many walls meet there: the stairs need one corner clear of them.',
  noDoor: 'The tower would have no door: leave open ground on one side.',
  noLadder: 'Its crew could not get up: leave open ground on one side for a ladder.',
  ...LAND_SAY,
};

/** 18: the player's 'build' command: paid for at once if nothing waits and the stores have enough, or else it joins the line. */
export function placeSite(s: SimState, kind: BuildableKind, x: number, y: number, turn?: number): boolean {
  const problem = siteProblem(s, kind, x, y);
  if (problem || !mustWait(s, kind, x, y)) return build(s, kind, x, y, turn, false, problem);
  const size = BUILDINGS[kind].size;
  // Its road is laid now (gravel is free), and its door is settled, so what waits is what comes.
  if (kind === 'fisher') turn = jettyTurn(s, x, y, turn);
  if (!ROADLESS.has(kind)) {
    turn ??= doorTurn(s, x, y, size);
    if (asksRoad(s, kind) && !besideJoined(s, x, y, size)) layRoad(s, missingPiece(s, x, y, size)!.lay);
  }
  joinLine(s, { kind, x, y, turn: turn ?? null, grade: 0, tiles: [] });
  return true;
}

/** 18: pays for the sites in line, oldest first, each in full, until one costs more than the stores hold. Runs after every tick's commands. */
export function payLine(s: SimState): void {
  while (s.waiting.length) {
    const w = s.waiting[0]!;
    if (!(w.kind === 'wall' ? payWall(s, w) : paySite(s, w))) return;
  }
}

/** Pays for a waiting building and puts it up; false if the stores are short. One whose ground has changed since is dropped, so it can't hold up the rest. */
function paySite(s: SimState, w: Waiting): boolean {
  if (costProblem(s, w.kind, w.x, w.y)) return false;
  leaveLine(s, w);
  const p = buildProblem(s, w.kind, w.x, w.y);
  if (p && !lacksRoad(p)) emit(s, 'denied', `A site that waited its turn can’t go up any more. ${PROBLEM_SAY[p]}`);
  else build(s, w.kind, w.x, w.y, w.turn ?? undefined, p !== null, p, w.id); // a road cut since is no reason
  return true;
}

/** Pays for a waiting wall, tile by tile; false if the stores ran short before its end. */
function payWall(s: SimState, w: Waiting): boolean {
  while (w.tiles.length) {
    const t = w.tiles[0]!;
    const x = t % GRID;
    const y = (t - x) / GRID;
    const what = wallTile(s, w, x, y);
    if (what) {
      const cost = stepCost({ x, y, what }, w.grade);
      if (s.wood < cost.wood || s.stone < cost.stone) return false;
      layStep(s, { x, y, what }, w.grade);
    }
    w.tiles.shift();
    s.gridRev++;
  }
  leaveLine(s, w);
  return true;
}

/** What a waiting wall does on one of its tiles as things stand now: null if something else came there, or the wall is there already. */
export function wallTile(s: SimState, w: Waiting, x: number, y: number): WallStep['what'] | null {
  const b = buildingAt(s, x, y);
  if (b && b.kind !== 'lamp') return w.grade === 1 && b.kind === 'wall' && b.grade === 0 ? 'upgrade' : null;
  if (isLaid(s, tileIndex(x, y)) || landProblem(s, 'wall', x, y)) return null;
  // The tiles already paid for are walls by now.
  const onLine = (t: number): boolean => w.tiles.includes(t) || buildingAt(s, t % GRID, Math.floor(t / GRID))?.kind === 'wall';
  return lockedBy(s, 'gate') === null && roadCrossed(roadMask(s), onLine, x, y) && !landProblem(s, 'gate', x, y) ? 'gate' : 'wall';
}

/** Places a building and pays for it. `again` (7p): it goes up where it stood, whatever has become of its road. `id` (18): the one its site had while it waited, so a house keeps its look. */
export function build(s: SimState, kind: BuildableKind, x: number, y: number, turn?: number, again = false, problem = buildProblem(s, kind, x, y), id?: number): boolean {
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
  const b = addBuilding(s, kind, x, y, false, turn, id);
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
  return wallSteps(s, x0, y0, x1, y1, grade, (x, y, kind) => !isLaid(s, tileIndex(x, y)) && !landProblem(s, kind, x, y)).filter((step) => !isKept(s, tileIndex(step.x, step.y)));
}

/** What one step of a wall drag costs. */
export function stepCost(step: WallStep, grade: number): { wood: number; stone: number } {
  if (step.what === 'gate') return { wood: BUILDINGS.gate.wood, stone: 0 };
  if (step.what === 'upgrade' || grade === 1) return { wood: 0, stone: STONE_GRADE.wall.stone };
  return { wood: BUILDINGS.wall.wood, stone: 0 };
}

/** Pays for one step of a wall drag and does it (the caller checked the stores). */
function layStep(s: SimState, step: WallStep, grade: number): void {
  const cost = stepCost(step, grade);
  s.wood -= cost.wood;
  s.stone -= cost.stone;
  if (step.what === 'upgrade') {
    toStone(buildingAt(s, step.x, step.y)!, false);
    s.walkRev++;
    return;
  }
  const lamp = lampAt(s, step.x, step.y);
  if (lamp) removeBuilding(s, lamp);
  const b = addBuilding(s, step.what, step.x, step.y);
  if (grade === 1 && step.what === 'wall') toStone(b, true);
  addToStores(s, 'wood', clearUnder(s, b));
}

const STONE_LOCKED = 'Stone walls need a hall: raise your camp first.';

/** 18: the player's 'wall' command: the drag takes one place in line, and what the stores can pay for goes up at once if nothing waits before it. */
export function placeWall(s: SimState, x0: number, y0: number, x1: number, y1: number, grade = 0): boolean {
  if (grade === 1 && stoneLocked(s)) {
    emit(s, 'denied', STONE_LOCKED);
    return false;
  }
  const plan = wallPlan(s, x0, y0, x1, y1, grade === 1 ? 1 : 0);
  if (!plan.length) return false;
  joinLine(s, { kind: 'wall', x: plan[0]!.x, y: plan[0]!.y, turn: null, grade: grade === 1 ? 1 : 0, tiles: plan.map((p) => tileIndex(p.x, p.y)) });
  payLine(s);
  return true;
}

/**
 * Fills a dragged line at once, as far as the wood and stone go. A crossing the gate can't be paid for
 * gets a wall instead (so the line still closes). Returns how many tiles were built or upgraded.
 */
export function buildWall(s: SimState, x0: number, y0: number, x1: number, y1: number, grade = 0): number {
  const g = grade === 1 ? 1 : 0;
  if (g === 1 && stoneLocked(s)) {
    emit(s, 'denied', STONE_LOCKED);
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
    layStep(s, step, g);
    placed++;
  }
  if (short) emit(s, 'denied', `${g === 1 ? 'Stone' : 'Wood'} ran out: ${placed} of ${plan.length} wall tiles built.`);
  return placed;
}

/** 17: what a road between two clicks would do (its gates too), or null: no way there. The ghost and the command both read it. */
export function roadTrip(s: SimState, x0: number, y0: number, x1: number, y1: number, cobble = false): Way | null {
  const gates = lockedBy(s, 'gate') === null;
  return roadWay(s, x0, y0, x1, y1, cobble, (x, y) => gates && gateGround(s, x, y) && !isKept(s, tileIndex(x, y)));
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

/**
 * What demolishing building b gives back now: half its cost if it's finished, all of it for a site that
 * isn't. 25: the pointer says it and `demolish` pays it, so they can't differ.
 */
export function refundOf(s: SimState, b: Building): Partial<Record<Resource, number>> {
  if (b.kind === 'keep') return {};
  const def = BUILDINGS[b.kind];
  // 9c: a grand church or inn gives back both its prices (one still building: all of the second).
  const grand = grandOf(b);
  const back = b.work > 0 && !grand ? 1 : REFUND;
  let wood = Math.floor(def.wood * back);
  let stone = Math.floor(def.stone * back);
  if (grand) (wood += Math.floor(grand.wood * (b.work > 0 ? 1 : REFUND))), (stone += Math.floor(grand.stone * (b.work > 0 ? 1 : REFUND)));
  // 9g: its upgrades too, and all of one still being built.
  const more = stepsPrice(b);
  const next = b.up > 0 ? nextStep(b) : null;
  wood += Math.floor(more.wood * back) + (next?.wood ?? 0);
  stone += Math.floor(more.stone * back) + (next?.stone ?? 0);
  if (b.kind === 'farm') wood += Math.floor(fieldPrice(tilesOf(s, b.id)) * REFUND);
  if (b.kind === 'byre') for (const p of pasturesOf(s, b.id)) wood += pastureRefund(p); // 9p
  // 7c: a stone wall or gatehouse gives back its stone too (an upgrade still building: all of it).
  if (b.grade === 1 && (b.kind === 'wall' || b.kind === 'gate')) stone += Math.floor(STONE_GRADE[b.kind].stone * back);
  const out: Partial<Record<Resource, number>> = { wood, stone };
  // 7n: half its engine, as far as the stores have room.
  for (const [r, n] of engineRefund(b)) out[r] = (out[r] ?? 0) + Math.min(n, Math.max(0, capacity(s, r) - s[r] - (out[r] ?? 0)));
  return out;
}

/** Is it still going up, so that it gives all its cost back? (A church being made grand is finished.) */
export const isSite = (b: Building): boolean => b.work > 0 && !grandOf(b);

/** Demolish: a finished building gives half its cost back; a site that isn't finished gives it all; one that waits has cost nothing and only leaves the line (18). */
export function demolish(s: SimState, x: number, y: number): boolean {
  const w = waitingAt(s, x, y);
  if (w) return leaveLine(s, w), true;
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
  for (const [r, n] of Object.entries(refundOf(s, b)) as [Resource, number][]) s[r] += n;
  removeBuilding(s, b);
  retarget(s, b, true);
  if (b.kind === 'gate') closeRoad(s, b.x, b.y);
  return true;
}

/** 17: the road goes on where a gate it went through was taken away, so that doesn't cut it. */
function closeRoad(s: SimState, x: number, y: number): void {
  const at = (tx: number, ty: number): boolean => inGrid(tx, ty) && isRoad(s, tileIndex(tx, ty));
  if ((at(x - 1, y) && at(x + 1, y)) || (at(x, y - 1) && at(x, y + 1))) layRoad(s, [[x, y]]);
}
