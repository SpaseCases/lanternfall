// The bot mayor (M5): a scripted player for the headless year-runner and the economy tests.
// Pure like the rest of the sim: it reads the state and returns the commands a player would
// send (build, road, staff), at most one building at a time. It never writes the state.
//
// Its plan, checked in this order each time it's asked:
//   a woodcutter by the nearest good woods; a farm; enough farms and fields for the town (9b: a windmill
//   and a bakery at ten villagers, a granary, a gatherer's hut); a house when every bed is taken and food is in hand; a storehouse when a good
//   nears its cap; a quarry on stone; another woodcutter per twelve villagers (6c: the woods are
//   a long haul from the keep), or when all run short of trees; a mine on ore, a smelter and a
//   smithy once there are ten villagers. 7e: from autumn on, no house or storehouse while the
//   wood in hand won't last the winter as firewood; another woodcutter instead.
//   A building that needs a road (all but outposts) gets one to the keep's door just before it's
//   placed; an outpost gets its road once it's finished.
// 7p: a builder's hut at fourteen villagers (one builder in each until there are 30), another for every 30 buildings or where eight have none in reach.
// 9c: a well where homes have none, and from fourteen villagers a brewery (a field in six is barley), a tavern and a
// church; new farmhouses and fields go to open ground.
// 9p: a coop at ten villagers, a pigpen at fourteen, and from the hall on a byre with a pasture of cows and one of sheep.
// 9f: a market at fourteen villagers, a trading post and a weaver at sixteen (a field in eight is flax), and standing orders.
// 8a: with raids on, archer towers round the main building before anything else, enough for the band that's due;
// a barracks and squads once there are weapons.
// M6: when something it wants has no room on claimed land, or the town needs ore or stone it
// has no claim on, it claims the next region: clears its camp with the clearCamp command (the
// squads' job from M7), then builds an outpost there. One claim at a time.

import { STONE_GRADE, AREA, BUILDINGS, DAY_TICKS, DAYS_PER_SEASON, ENGINE, FIELD, FIREWOOD_PER_DAY, FOOD_PER_DAY, GRID, GROUND, HORSE, MERCS, PASTURE, RAID_WARNING, REPAIR, RESERVE, ROADLESS, SEAT, SQUAD, TILE, VILLAGERS_PER_HOUSE, VOLLEY, WOOD_REACH, raidPlan, type BuildableKind, type Deposit, type Tradable } from './config.ts';
import { buildProblem, lacksRoad } from './build.ts';
import { seasonOf, tickAt } from './clock.ts';
import { bushesNear } from './berries.ts';
import { herdsNear, jettyTurn, waterAt } from './wildlife.ts';
import { gravesLeft, yardPlan } from './yards.ts';
import { pasturePlan, pasturesOf } from './pastures.ts';
import { fieldPlan, fieldGround, groundOfField, tilesOf } from './fields.ts';
import { homesOf, inArea } from './happiness.ts';
import { eaters, foodOf } from './larder.ts';
import { parleyChoices } from './parley.ts';
import { choicesOf } from './townEvents.ts';
import { housingCap, villagerCount } from './economy.ts';
import { inGrid, keepOf, lampAt, tileIndex } from './grid.ts';
import { depositsAt, digTiles } from './nodes.ts';
import { hutInReach } from './repairs.ts';
import { besideJoined, missingPiece } from './roadWay.ts';
import { landBlocked } from './field.ts';
import { capacity } from './stores.ts';
import { bardProblem, steelProblem } from './army.ts';
import { horseProblem } from './stable.ts';
import type { Building, Command, Raid, SimState, Squad, Unit } from './types.ts';
import { claimProblem, regionAt, valleyOf } from './territory.ts';
import { prisonerProblem, prisoners } from './chiefs.ts';
import { standing } from './warlords.ts';
import { scoutBound } from './scouts.ts';
import { worthBack } from './lostLand.ts';
import { areaOf, canGrow, grandProblem, type GrandKind } from './grand.ts';
import { lockedBy, raiseProblem, regionCap, regionsHeld, seatLevel } from './seat.ts';
import type { RegionKind, SquadType } from './config.ts';
import { roomIn, squadsAt, squadsFree, stepProblem } from './upgrades.ts';
import { hireProblem, menIn, payOf } from './mercs.ts';

/** How often the year-runner asks the bot (ticks). */
export const BOT_EVERY = 150;
/** How far from the keep (tiles) the bot builds: 26 in the 64-tile valley, 36 since M6, 6c: BOT_REACH for the 768 m land (its keep region is about 80 tiles across). */
const BOT_REACH = 60;

function count(s: SimState, kind: Building['kind']): number {
  let n = 0;
  for (const b of s.buildings) if (b.kind === kind) n++;
  return n;
}

/** The free tiles around a footprint: the bot keeps a one-tile lane round every building (7i: a lamp post gives way, so it counts as free). */
function hasLane(s: SimState, x: number, y: number, size: number): boolean {
  for (let ty = y - 1; ty <= y + size; ty++) {
    for (let tx = x - 1; tx <= x + size; tx++) {
      if (!inGrid(tx, ty)) return false;
      if (s.grid[tileIndex(tx, ty)] && !lampAt(s, tx, ty)) return false;
    }
  }
  return true;
}

/** Live tree wood per tile (one pass over the nodes). */
function woodMap(s: SimState): Float64Array {
  const m = new Float64Array(GRID * GRID);
  for (const n of s.nodes) if (n.kind === 'tree' && n.left > 0) m[n.t]! += n.left;
  return m;
}

function woodInReach(m: Float64Array, cx: number, cy: number): number {
  let w = 0;
  const R = WOOD_REACH;
  for (let ty = Math.max(0, Math.floor(cy - R)); ty <= Math.min(GRID - 1, Math.ceil(cy + R)); ty++) {
    for (let tx = Math.max(0, Math.floor(cx - R)); tx <= Math.min(GRID - 1, Math.ceil(cx + R)); tx++) {
      const dx = tx + 0.5 - cx;
      const dy = ty + 0.5 - cy;
      if (dx * dx + dy * dy <= R * R) w += m[tileIndex(tx, ty)]!;
    }
  }
  return w;
}

/**
 * 6c: outposts, mines and quarries go where the land is (an outpost in the region it claims, a
 * mine on its ore), which on the big land is often past BOT_REACH; the rest stay near the keep.
 */
const ANY_DISTANCE: ReadonlySet<BuildableKind> = new Set(['outpost', 'mine', 'quarry']);

/** The best spot for a building, by a score (higher is better), or null. Scans every other tile. */
function place(s: SimState, kind: BuildableKind, score: (x: number, y: number, cx: number, cy: number, d: number) => number, anywhere = false): [number, number] | null {
  const keep = keepOf(s);
  if (!keep) return null;
  const size = BUILDINGS[kind].size;
  const kx = keep.x + 1.5;
  const ky = keep.y + 1.5;
  let best: [number, number] | null = null;
  let bestScore = -Infinity;
  for (let y = 1; y < GRID - size - 1; y++) {
    for (let x = 1; x < GRID - size - 1; x++) {
      if ((x + y) % 2) continue;
      const cx = x + size / 2;
      const cy = y + size / 2;
      const d = Math.sqrt((cx - kx) ** 2 + (cy - ky) ** 2);
      if (d > BOT_REACH && !anywhere && !ANY_DISTANCE.has(kind)) continue;
      // The score first: it's cheap, and only a better spot is worth asking the rules about.
      const v = score(x, y, cx, cy, d);
      if (v <= bestScore || !hasLane(s, x, y, size)) continue;
      const problem = buildProblem(s, kind, x, y);
      // It lays the road itself, if one can get there.
      if (problem && (!lacksRoad(problem) || !missingPiece(s, x, y, size, true))) continue;
      bestScore = v;
      best = [x, y];
    }
  }
  return best;
}

function buildAt(s: SimState, kind: BuildableKind, score: Parameters<typeof place>[2], anywhere = false): Command[] {
  const at = place(s, kind, score, anywhere);
  if (!at) return [];
  const [x, y] = at;
  const road = lacksRoad(buildProblem(s, kind, x, y)) ? roadTo(s, x, y, BUILDINGS[kind].size) : [];
  return [...road, { t: 'build', kind, x, y, now: true }];
}

const near = (_x: number, _y: number, _cx: number, _cy: number, d: number): number => -d;

/**
 * The road a footprint lacks (17: from the nearest road that reaches the keep, any distance), as
 * straight pieces, so that each is laid just where it was worked out.
 */
function roadTo(s: SimState, x: number, y: number, size: number): Command[] {
  const piece = missingPiece(s, x, y, size, true);
  if (!piece?.lay.length) return [];
  const out: Command[] = [];
  const path = [...piece.path].reverse(); // from the road's end, so that it's joined all along
  let a = path[0]!;
  for (let i = 1; i <= path.length; i++) {
    const p = path[i - 1]!;
    const q = path[i];
    if (q && (q[0] === a[0] || q[1] === a[1])) continue;
    out.push({ t: 'road', x0: a[0], y0: a[1], x1: p[0], y1: p[1] });
    a = p;
  }
  return out;
}

/** A finished building whose road isn't laid yet, or was cut (one a call). */
function nextRoad(s: SimState): Command[] {
  for (const b of s.buildings) {
    if (b.work > 0 || b.kind === 'keep' || ROADLESS.has(b.kind as BuildableKind)) continue;
    const size = BUILDINGS[b.kind].size;
    if (besideJoined(s, b.x, b.y, size)) continue;
    const cmds = roadTo(s, b.x, b.y, size);
    if (cmds.length) return cmds;
  }
  return [];
}

/** Days of food the town needs in hand: until the next harvest starts (from autumn, next year's), at least four. */
function daysToHarvest(s: SimState): number {
  const yearTicks = DAY_TICKS * DAYS_PER_SEASON * 4;
  const autumn = DAY_TICKS * DAYS_PER_SEASON * 2;
  const inYear = s.tick % yearTicks;
  const ticks = inYear < autumn ? autumn - inYear : yearTicks - inYear + autumn;
  return Math.max(4, ticks / DAY_TICKS + 1);
}

/** 7e: wood the town will burn as firewood before spring (from autumn on; 0 before). */
function firewoodNeed(s: SimState, villagers: number): number {
  const season = Math.floor((s.tick % (DAY_TICKS * DAYS_PER_SEASON * 4)) / (DAY_TICKS * DAYS_PER_SEASON));
  if (season < 2) return 0;
  const intoSeason = (s.tick % (DAY_TICKS * DAYS_PER_SEASON)) / DAY_TICKS;
  const winterDays = season === 2 ? DAYS_PER_SEASON : DAYS_PER_SEASON - intoSeason;
  return Math.ceil(villagers * FIREWOOD_PER_DAY * winterDays);
}

/** 9b: tiles of field the bot gives a farmhouse, what a villager's food for the year takes (the spoilt part too), and how much more than the plain need it keeps before it lets more people in. */
const FARM_TILES = 33;
const TILES_EACH = 2.5;
const SPARE = 1.35;
const tilesWanted = (villagers: number): number => Math.ceil((villagers + (villagers < 10 ? 5 : 8)) * TILES_EACH);

/** 9l: there's fruit on the bushes a hut could reach (15: all year, until they're picked; again in spring). */
function berriesOut(s: SimState): boolean {
  const mid = GRID / 2;
  return s.bushes.some((b) => b.left > 0 && Math.hypot((b.t % GRID) - mid, Math.floor(b.t / GRID) - mid) <= FORAGE_FAR);
}

/** 9b: the food in store, and what the grain will make once there's a mill and a bakery for it. */
function larderWorth(s: SimState): number {
  const bakes = (['windmill', 'bakery'] as const).every((k) => s.buildings.some((b) => b.kind === k && b.work === 0));
  return foodOf(s) + (bakes ? 2 * (s.wheat + s.flour) : 0);
}

/** 9c: a place in town: near, but not so close to a field that it crowds the crop. */
const inTown = (s: SimState) => (x: number, y: number, _cx: number, _cy: number, d: number): number =>
  -d - (s.fields.some((f) => x + 1 > f.x - GROUND.near && x < f.x + f.w + GROUND.near && y + 1 > f.y - GROUND.near && y < f.y + f.h + GROUND.near) ? 12 : 0);

/** 9c: ground for a farmhouse: near, but clear of the town's houses and workshops. */
const openGround = (s: SimState) => (x: number, y: number, _cx: number, _cy: number, d: number): number => -d - (1.25 - fieldGround(s, { x: x - 2, y: y - 2, w: 6, h: 6 }).share) * 30;

/** 9m: once there's a morgue, a graveyard near it with room in it, off to the side of the town. */
function graveyard(s: SimState): Command[] {
  const m = s.buildings.find((b) => b.kind === 'morgue' && b.work === 0);
  if (!m || s.yards.some((g) => gravesLeft(g) > 0) || s.tick % DAY_TICKS > DAY_TICKS / 12) return [];
  let best: Command | null = null;
  let bestD = Infinity;
  for (let y = m.y - 16; y <= m.y + 16; y++) {
    for (let x = m.x - 16; x <= m.x + 16; x++) {
      const d = (x + 2 - m.x) ** 2 + (y + 1.5 - m.y) ** 2;
      if (d >= bestD || yardPlan(s, x, y, x + 5, y + 4).problem) continue;
      bestD = d;
      best = { t: 'yard', x0: x, y0: y, x1: x + 5, y1: y + 4 };
    }
  }
  return best ? [best] : [];
}

/** 9p: a finished byre's pastures: cows on 8×5, then sheep on 6×5, on the nearest free ground. */
function herding(s: SimState): Command[] {
  if (s.tick % DAY_TICKS > DAY_TICKS / 12) return [];
  const b = s.buildings.find((o) => o.kind === 'byre' && o.work === 0 && pasturesOf(s, o.id).length < 2);
  if (!b || s.wood < firewoodNeed(s, villagerCount(s)) + 40) return [];
  const animal = pasturesOf(s, b.id).some((p) => p.flock.kind === 'cow') ? 'sheep' : 'cow';
  const [long, wide] = animal === 'cow' ? [8, 5] : [6, 5];
  let best: Command | null = null;
  let bestD = Infinity;
  for (let y = b.y - PASTURE.reach; y <= b.y + PASTURE.reach; y++) {
    for (let x = b.x - PASTURE.reach; x <= b.x + PASTURE.reach; x++) {
      for (const [w, h] of [[long, wide], [wide, long]] as const) {
        const d = (x + w / 2 - b.x - 1.5) ** 2 + (y + h / 2 - b.y - 1.5) ** 2;
        if (d >= bestD || pasturePlan(s, x, y, x + w - 1, y + h - 1).problem) continue;
        bestD = d;
        best = { t: 'pasture', x0: x, y0: y, x1: x + w - 1, y1: y + h - 1, animal };
      }
    }
  }
  return best ? [best] : [];
}

/** 9b: the fields: another 3×4 by a farmhouse with room while the town wants more, and half of them wheat once there's a bakery. */
function tillage(s: SimState): Command[] {
  const farms = s.buildings.filter((b) => b.kind === 'farm' && b.work === 0);
  if (!farms.length) return [];
  const bakes = s.buildings.some((b) => b.kind === 'bakery' && b.work === 0);
  const season = seasonOf(s.tick);
  if (season === 'winter' || season === 'spring') {
    // 9c: a field in six for the brewery.
    if (s.barley < 60 /* 9l: a year's brewing and more */ && s.buildings.some((b) => b.kind === 'brewery' && b.work === 0) && s.fields.length >= 3 && s.fields.filter((f) => f.crop === 'barley').length < Math.ceil(s.fields.length / 6)) {
      const f = s.fields.find((o) => o.grown === 0 && o.crop !== 'barley' && o.crop !== 'flax');
      if (f) return [{ t: 'crop', id: f.id, crop: 'barley' }];
    }
    // 9f: and one in eight for the weaver.
    if (s.buildings.some((b) => b.kind === 'weaver' && b.work === 0) && s.fields.length >= 4 && s.fields.filter((f) => f.crop === 'flax').length < Math.ceil(s.fields.length / 8)) {
      const f = s.fields.find((o) => o.grown === 0 && o.crop === 'veg');
      if (f) return [{ t: 'crop', id: f.id, crop: 'flax' }];
    }
    const idle = s.barley >= 120 && s.fields.find((o) => o.crop === 'barley' && o.grown === 0);
    if (idle) return [{ t: 'crop', id: idle.id, crop: 'veg' }];
    const wheat = s.fields.filter((f) => f.crop === 'wheat').length;
    if (bakes && wheat < Math.floor(s.fields.length / 2)) {
      const f = s.fields.find((o) => o.crop === 'veg' && o.grown === 0);
      if (f) return [{ t: 'crop', id: f.id, crop: 'wheat' }];
    }
  }
  const villagers = villagerCount(s);
  const laid = s.fields.reduce((a, f) => a + (f.crop === 'barley' || f.crop === 'flax' ? 0 : f.w * f.h * groundOfField(s, f)), 0); // 9c: by what the ground bears
  if (laid >= tilesWanted(villagers) || s.wood < BUILDINGS.house.wood + firewoodNeed(s, villagers)) return [];
  for (const b of farms) {
    if (tilesOf(s, b.id) + 12 > FARM_TILES) continue;
    let best: Command | null = null;
    let bestD = Infinity;
    for (let y = b.y - FIELD.reach; y <= b.y + FIELD.reach; y++) {
      for (let x = b.x - FIELD.reach; x <= b.x + FIELD.reach; x++) {
        for (const [w, h] of [[4, 3], [3, 4]] as const) {
          const d = (x + w / 2 - b.x - 1) ** 2 + (y + h / 2 - b.y - 1) ** 2;
          if (d >= bestD || fieldPlan(s, x, y, x + w - 1, y + h - 1, b.id).problem) continue;
          // 9c: open ground first: each tenth of the crop lost to crowding counts as ground further off.
          const far = d + (1.25 - fieldGround(s, { x, y, w, h }).share) * 100;
          if (far >= bestD) continue;
          bestD = far;
          best = { t: 'field', x0: x, y0: y, x1: x + w - 1, y1: y + h - 1, crop: 'veg' };
        }
      }
    }
    if (best) return [best];
  }
  // No room by any of them: another farmhouse, on other ground.
  return s.buildings.some((b) => b.kind === 'farm' && b.work > 0) ? [] : buildAt(s, 'farm', openGround(s));
}

/** Is there a live deposit of `res` on claimed land? */
function claimedDeposit(s: SimState, res: Deposit): boolean {
  if (!s.territory) return true;
  for (const n of s.nodes) {
    if (n.kind !== res || n.left <= 0) continue;
    const x = n.t % GRID;
    if (s.regions[regionAt(s, x, (n.t - x) / GRID)]?.claimed) return true;
  }
  return false;
}

/** M6: the next step of claiming a region (28: one it lost with workplaces in it before any other; then a kind it needs, else the nearest to the keep). */
export function claimNext(s: SimState, want: RegionKind | Deposit | null): Command[] {
  if (!s.territory || s.regions.some((r) => r.outpost >= 0 && !r.claimed)) return [];
  if (regionsHeld(s) >= regionCap(s)) return []; // 7f: raise the main building first
  const v = valleyOf(s);
  const keep = keepOf(s);
  if (!keep) return [];
  // 9e: or a region with that in the ground.
  const has = new Set(want === null || want === 'ore' ? [] : s.nodes.filter((n) => n.kind === want && n.left > 0).map((n) => v.regionOf[n.t]!));
  let pick = -1;
  let best = Infinity;
  for (const reg of v.regions) {
    const p = claimProblem(s, reg.id);
    if (p !== null && p !== 'camp' && p !== 'hidden') continue;
    if (standing(s, reg.id)) continue; // 8c: its camps are cleared for free, but a stronghold takes an army
    const d = (reg.hx - keep.x) ** 2 + (reg.hy - keep.y) ** 2 - (want && (reg.kind === want || has.has(reg.id)) ? 1e6 : 0) - (worthBack(s, reg.id) ? 1e9 : 0);
    if (d < best) (best = d), (pick = reg.id);
  }
  if (pick < 0) return [];
  // 7h: land out of sight is scouted first.
  if (!s.regions[pick]!.revealed) {
    if (scoutBound(s, pick)) return [];
    const post = s.buildings.find((b) => b.kind === 'scoutpost');
    if (!post) return buildAt(s, 'scoutpost', near);
    return post.work > 0 ? [] : [{ t: 'scout', region: pick, on: true }];
  }
  if (s.regions[pick]!.camp === 'held') return [{ t: 'clearCamp', region: pick }];
  const reg = v.regions[pick]!;
  // The outpost: inside the region, as near the keep as the region allows.
  return buildAt(s, 'outpost', (x, y, _cx, _cy, d) => (regionAt(s, x, y) === pick ? -d - Math.abs(x - reg.hx) * 0.01 : -Infinity));
}

/** 9l: ore in store at which the mayor sends no more men down that seam. */
const ORE_READY = 60;

/**
 * 9k: who works where. The game fills every farm and woodcutter to the last hand before it sends anyone
 * to the stone, so the mayor asks each workplace for only the hands the town needs there now: the fields
 * and a first woodcutter, a hand or two on the stone while it's short, food, the crafts that have something
 * to work on, and what's left cuts wood. Nobody is asked for beyond the hands there are.
 */
function staffing(s: SimState, reserve: number): Command[] {
  const villagers = villagerCount(s);
  let left = Math.max(0, villagers - reserve);
  const want = new Map<number, number>();
  const all = s.buildings.filter((b) => b.work <= 0 && BUILDINGS[b.kind].workers > 0);
  const of = (...kinds: BuildableKind[]): Building[] => kinds.flatMap((k) => all.filter((b) => b.kind === k));
  const give = (them: Building[], n: number, most = Infinity): void => {
    for (const b of them) {
      const more = Math.max(0, Math.min(n, BUILDINGS[b.kind].workers) - (want.get(b.id) ?? 0));
      const k = Math.min(more, left, most);
      if (k <= 0) continue;
      want.set(b.id, (want.get(b.id) ?? 0) + k);
      left -= k;
      most -= k;
    }
  };
  for (const b of s.buildings) if (b.engine) left -= b.workers.length; // a crew on a tower stays there
  const level = seatLevel(s);
  const next = SEAT.raise[Math.min(3, level + 1)]!;
  const seams = (res: Deposit): Building[] => of('mine').filter((b) => digTiles(s, res, b.x, b.y, BUILDINGS.mine.size).length > 0);
  const quarries = of('quarry').filter((b) => digTiles(s, 'stone', b.x, b.y, BUILDINGS.quarry.size).length > 0);
  const cutters = of('woodcutter').filter((b) => !b.note.startsWith('No trees'));
  const worth = larderWorth(s);
  const day = FOOD_PER_DAY * villagers;
  // The fields want tending from spring on, however full the larder is now: only stores with no room left spare the farmers.
  const full = s.veg >= capacity(s, 'veg') * 0.95 && (!of('bakery').length || s.wheat >= capacity(s, 'wheat') * 0.95);
  const hungry = worth < day * 5;
  const winter = seasonOf(s.tick) === 'winter';
  const stoneShort = s.stone < Math.min(capacity(s, 'stone') * 0.9, (level < 3 ? next.stone : 150) + 80);
  const woodShort = s.wood < Math.min(capacity(s, 'wood') * 0.9, next.wood + firewoodNeed(s, villagers) + 120);
  const fruit = (b: Building): boolean => bushesNear(s, b.x, b.y).some((o) => o.left > 0);
  const forage = [...of('hunter', 'fisher', 'coop'), ...of('gatherer').filter(fruit)];
  // 9l: a town of four puts one man on the fields, one on the wood and one after deer or berries: two farmers and two cutters left nobody to feed newcomers.
  if (!winter && !full) give(of('farm'), villagers < 6 ? 1 : 2);
  if (villagers < 14) (give(cutters, 1, 1), give(of('hunter'), 1, 1), give(of('gatherer').filter(fruit), 1));
  give(cutters, 2, 2);
  if (hungry) give(forage, 1);
  // Whichever is further from what the next level costs comes first.
  const woodFirst = s.wood / (next.wood + 60) < s.stone / (next.stone + 20);
  if (stoneShort && !woodFirst) give(quarries, 2, villagers < 8 ? 1 : 2);
  if (s.wheat > 0) give(of('windmill'), 1);
  if (s.flour > 0) give(of('bakery'), villagers < 30 ? 1 : 2);
  give(of('builder'), 1, villagers < 14 ? 1 : 2);
  if (woodShort) give(cutters, 2, woodFirst ? 6 : 4);
  if (s.dead.length) give(of('morgue'), 1);
  give(forage, 1);
  if (stoneShort) give(quarries, 2);
  // Iron and weapons, then the comforts, then the other ores.
  // 9l: whoever works a thing comes before whoever digs more of it, and the seams rest once a few days' work lies ready.
  if (s.iron > 0) give(of('smithy'), 1);
  if (s.ore > 0) give(of('smelter'), 1);
  if (s.ore < ORE_READY) give(seams('ore'), 2);
  give(of('byre'), winter ? 1 : 2);
  if (s.barley > 0) give(of('brewery'), 1);
  give(of('tavern', 'church', 'smokehouse', 'pigpen'), 1);
  if (s.wool > 0 || s.flax > 0) give(of('weaver'), 1);
  for (const [res, shop] of [['coal', 'forge'], ['copper', 'coppersmith'], ['goldore', 'mint']] as const) {
    if (s[res] > 0) give(of(shop), 1);
    if (s[res] < ORE_READY) give(seams(res), 2);
  }
  if (s.wood < capacity(s, 'wood') * 0.95) give(cutters, 2);
  if (s.stone < capacity(s, 'stone') * 0.9) give(quarries, 2);
  give(of('forester', 'builder', 'morgue'), 2);
  return all.filter((b) => !b.engine && b.staff !== (want.get(b.id) ?? 0)).map((b) => ({ t: 'staff', id: b.id, n: want.get(b.id) ?? 0 }));
}

/** What the bot mayor does now. */
export function botCommands(s: SimState): Command[] {
  if (s.outcome !== 'playing') return [];
  // 8a: a small town under raids can't spare anyone: one hand free.
  // 9l: with wood to spare and sites waiting, a hand in six more builds.
  const more = s.wood >= 200 && s.buildings.some((b) => b.work > 0 && b.kind !== 'lamp') ? Math.floor(villagerCount(s) / 6) : 0;
  const free = (raidsOn(s) && villagerCount(s) < 14 ? 1 : RESERVE) + more;
  const hands: Command[] = s.reserve === free ? [] : [{ t: 'reserve', n: free }];
  // Four times a day is often enough (a man moved about all day only walks), or when a new workplace opens.
  if (s.tick % (DAY_TICKS / 4) < BOT_EVERY || s.buildings.some((b) => b.work <= 0 && b.staff > 0 && !b.workers.length)) hands.push(...staffing(s, free));
  return [...hands, ...tillage(s), ...graveyard(s), ...herding(s), ...trading(s), ...choosing(s), ...jailer(s), ...muster(s), ...spending(s), ...facing(s), ...buildNext(s)];
}

/** 33: a warlord it holds: kept till the first sign that he's getting out (or, with no dungeon, not at all), then freed for a truce. */
const jailer = (s: SimState): Command[] => prisoners(s).filter((w) => (w.signs > 0 || !w.dungeon) && !prisonerProblem(s, w.id)).slice(0, 1).map((w) => ({ t: 'lordFree', lord: w.id }));

/** 9t: the first answer to a town event (9s: or to a warlord) that it can pay for and that leaves it a reserve; its last answer (the default) is free. */
function choosing(s: SimState): Command[] {
  const t = s.town.card;
  const p = s.parley.card;
  const c = t ?? p;
  if (!c) return [];
  const spare = eaters(s) * FOOD_PER_DAY * 2;
  const all = t ? choicesOf(s, t) : parleyChoices(s, p!);
  const i = all.findIndex((o) => !o.problem && (!o.food || foodOf(s) - o.food >= spare) && (!o.gold || s.gold >= o.gold * 1.5) && (!o.wood || s.wood >= o.wood * 2) && !(o.general || o.risky));
  return [{ t: t ? 'town' : 'parley', no: c.no, choice: i < 0 ? all.length - 1 : i }];
}

/** 9f: what the caravans are told: sell all the cloth, spare wares, wood and stone; buy food when the stores won't see out the season. */
function trading(s: SimState): Command[] {
  if (!s.buildings.some((b) => b.kind === 'tradepost' && b.work === 0)) return [];
  const villagers = villagerCount(s);
  const need = Math.ceil((villagers * FOOD_PER_DAY * 3) / 20) * 20;
  const hungry = larderWorth(s) < need * 2;
  const spare = Math.floor((capacity(s, 'wood') * 0.8) / 20) * 20;
  const want: [Tradable, number | null, number | null][] = [['cloth', 0, null], ['wares', 10, null], ['ale', 60, null] /* 9l */, ['wood', spare, null], ['stone', spare, null], ['veg', null, hungry ? need : null], ['bread', null, hungry ? need : null]];
  for (const [good, above, below] of want) {
    const o = s.trade.orders.find((q) => q.good === good);
    if ((o?.above ?? null) !== above || (o?.below ?? null) !== below) return [{ t: 'tradeOrder', good, above, below }];
  }
  return [];
}

/** 8a: are raids on? The year runner and most tests play without them, and then nothing is spent on defence. */
const raidsOn = (s: SimState): boolean => s.nextRaid < 1e5;

/** 8a: the biggest band due in the next few days (BOT_AHEAD), in men; a siege counts for a quarter more. */
function threat(s: SimState): number {
  let most = 0;
  for (let i = s.nextRaid; i < s.nextRaid + 6; i++) {
    const p = raidPlan(i, s.level);
    if (tickAt(p.day, p.hour) - s.tick > BOT_AHEAD) break;
    most = Math.max(most, p.size * (p.siege ? 1.25 : 1));
  }
  return most;
}
const BOT_AHEAD = 1.8 * DAY_TICKS + RAID_WARNING;

/** 8a: archer towers in a close ring round the main building, one for every few men expected. */
function towersNext(s: SimState): (() => Command[]) | null {
  if (!raidsOn(s)) return null;
  const towers = s.buildings.filter((b) => b.kind === 'tower');
  // 9k: one tower comes before the hall takes the stone; the first band finds a bare camp otherwise.
  // 9l: and no more than the town can crew: half of it climbs, two to a tower.
  const want = Math.max(1, Math.min(14, Math.ceil(threat(s) / 2.6), 1 + Math.ceil(villagerCount(s) / 4)));
  if (towers.length >= want || s.wood < BUILDINGS.tower.wood || s.stone < BUILDINGS.tower.stone) return null;
  // Apart from each other, near enough that they cover the keep's doors.
  return () => buildAt(s, 'tower', (_x, _y, cx, cy, d) => {
    let gap = 9;
    for (const b of towers) gap = Math.min(gap, Math.abs(b.x + 0.5 - cx) + Math.abs(b.y + 0.5 - cy));
    return d > 11 ? -Infinity : gap - Math.abs(d - 5.5) * 1.5;
  });
}

/** 9k: engine towers from the manor on, one for every 14 men expected, each with a ballista; near enough to the main building to cover its doors. */
function enginesNext(s: SimState): Command[] {
  if (!raidsOn(s)) return [];
  const towers = s.buildings.filter((b) => b.kind === 'enginetower');
  const c = ENGINE.ballista.cost;
  const bare = towers.find((b) => b.work <= 0 && !b.engine);
  if (bare) return s.wood >= c.wood + 40 && s.iron >= c.iron ? [{ t: 'engine', kind: 'ballista', x: bare.x, y: bare.y }] : [];
  if (lockedBy(s, 'enginetower') !== null || towers.length >= Math.min(3, Math.floor(threat(s) / 14)) || s.iron < c.iron || s.wood < 110 || s.stone < BUILDINGS.enginetower.stone + 20) return [];
  return buildAt(s, 'enginetower', (_x, _y, cx, cy, d) => {
    let gap = 12;
    for (const b of towers) gap = Math.min(gap, Math.hypot(b.x + 1 - cx, b.y + 1 - cy));
    return d > 13 ? -Infinity : gap - Math.abs(d - 8) * 1.5;
  });
}

/** 9k: a palisade round the heart of the town, on the square that fewest buildings stand in the way of; where it crosses a road the game makes a gate. */
function ringNext(s: SimState): Command[] {
  const keep = keepOf(s);
  if (!raidsOn(s) || !keep || seatLevel(s) < 1 || villagerCount(s) < 14 || count(s, 'wall') > 12) return [];
  let best = 0;
  let least = Infinity;
  for (let r = 9; r <= 16; r++) {
    let blocked = 0;
    for (let i = -r; i <= r; i++) for (const [x, y] of [[i, -r], [i, r], [-r, i], [r, i]] as const) {
      const t = tileIndex(keep.x + 1 + x, keep.y + 1 + y);
      if (landBlocked(s)[t] || s.buildings.some((b) => b.kind !== 'lamp' && keep.x + 1 + x >= b.x && keep.x + 1 + x < b.x + BUILDINGS[b.kind].size && keep.y + 1 + y >= b.y && keep.y + 1 + y < b.y + BUILDINGS[b.kind].size)) blocked++;
    }
    const v = blocked / r + r * 0.04;
    if (v < least) (least = v), (best = r);
  }
  if (s.wood < best * 8 * BUILDINGS.wall.wood + 4 * BUILDINGS.gate.wood + firewoodNeed(s, villagerCount(s)) + 60) return [];
  const [x0, y0, x1, y1] = [keep.x + 1 - best, keep.y + 1 - best, keep.x + 1 + best, keep.y + 1 + best];
  return [{ t: 'wall', x0, y0, x1, y1: y0, now: true }, { t: 'wall', x0: x1, y0, x1, y1, now: true }, { t: 'wall', x0: x1, y0: y1, x1: x0, y1, now: true }, { t: 'wall', x0, y0: y1, x1: x0, y1: y0, now: true }];
}

/** 9l: stone to spare (over what the next level costs) faces the palisade: the gates, then the walls, a few at a time and never with raiders about. */
function facing(s: SimState): Command[] {
  if (!raidsOn(s) || s.raids.some((r) => !r.done) || seatLevel(s) < 2) return [];
  const works = s.buildings.filter((b) => b.kind === 'wall' || b.kind === 'gate');
  let n = 4 - works.filter((b) => b.work > 0).length;
  let left = s.stone - (seatLevel(s) < 3 ? SEAT.raise[3]!.stone : 60) - 40;
  const out: Command[] = [];
  for (const kind of ['gate', 'wall'] as const) for (const b of works) {
    if (b.kind !== kind || b.grade === 1 || b.work > 0) continue;
    if (n <= 0 || left < STONE_GRADE[kind].stone) return out;
    out.push({ t: 'upgrade', x: b.x, y: b.y });
    (left -= STONE_GRADE[kind].stone), n--;
  }
  return out;
}

/** 9k: what gold and iron buy the squads: horses, steel arms, armour for the horses; and the day's tax by how people feel. */
function spending(s: SimState): Command[] {
  const out: Command[] = [];
  const tax = s.mood.score < 35 ? 0 : s.mood.score > 62 && s.gold < 150 ? 2 : 1;
  if (s.tick % DAY_TICKS < BOT_EVERY && s.tax !== tax) out.push({ t: 'tax', level: tax });
  if (!raidsOn(s)) return out;
  if (s.horses < 8 && s.gold >= HORSE.gold * 8 + 60 && horseProblem(s) === null && !s.squads.some((q) => q.type === 'cavalry')) out.push({ t: 'horses', n: 8 - s.horses });
  for (const q of s.squads) {
    if (steelProblem(s, q) === null) return [...out, { t: 'steel', squad: q.id }];
    if (s.iron >= 50 && bardProblem(s, q) === null) return [...out, { t: 'bard', squad: q.id }];
  }
  return out;
}

/** 9l: gold at which the mayor hires whoever will come, however many soldiers there are. */
const RICH = 350;

/** 8a: squads: archers, then pikemen, while there are weapons and hands; they stand by the main building and go for raiders who come near it (9v: with their tactics, `fightOrder`). */
function muster(s: SimState): Command[] {
  const keep = keepOf(s);
  if (!raidsOn(s) || !keep) return [];
  const out: Command[] = [];
  const men = s.units.filter((u) => u.kind === 'soldier').length;
  const free = squadsFree(s);
  const own = s.squads.filter((q) => !q.hired);
  const hired = s.squads.filter((q) => q.hired).reduce((n, q) => n + menIn(s, q), 0);
  const wanted = own.reduce((a, q) => a + q.want, 0);
  // 9l: the hall's six as soon as there is a hall; the barracks' squads as before.
  const size = free.barracks ? 8 : SQUAD.hall;
  if ((free.barracks || free.hall) && s.weapons >= 4 && wanted + size <= (villagerCount(s) + men - hired) * 0.45) out.push({ t: 'recruit', barracks: -1, type: nextSquad(s), size });
  // 9l: mercenaries, when a band is due that outnumbers the soldiers and there's gold for them and for four mornings.
  if (threat(s) > men || (threat(s) > 0 && s.gold >= RICH)) {
    const type = (['pike', 'archer', 'knight', 'cavalry'] as const).find((t) => hireProblem(s, t) === null && s.gold >= MERCS[t].hire + 4 * MERCS[t].men * MERCS[t].keep + s.squads.reduce((n, q) => n + (q.hired ? 4 * payOf(s, q) : 0), 0));
    if (type) out.push({ t: 'hire', type });
  }
  const [kx, kz] = [(keep.x + 1.5) * TILE, (keep.y + 1.5) * TILE];
  /** The raider nearest the main building within 40 m (32: of one camp's, with `raid`). */
  const nearest = (raid = -1): Unit | null => {
    let foe: Unit | null = null;
    let bd = 40 ** 2;
    for (const u of s.units) {
      if ((u.kind !== 'raider' && u.kind !== 'ram') || u.camp >= 0 || u.hp <= 0 || (raid >= 0 && u.raid !== raid)) continue;
      const d = (u.x - kx) ** 2 + (u.z - kz) ** 2;
      if (d < bd) (bd = d), (foe = u);
    }
    return foe;
  };
  const any = nearest();
  // 32: against two camps the squads are shared out by their men, each lot between the main building and its camp.
  const camps = s.raids.filter((r) => !r.done && !r.leaving && r.siege > 0 && r.seen && r.gx >= 0);
  const against = camps.length === 2 ? shareSquads(s, camps[0]!, camps[1]!) : null;
  const foes = new Map(camps.map((r) => [r.id, against ? nearest(r.id) : null]));
  for (const q of s.squads) {
    if (q.state === 'broken') continue;
    const camp = against?.get(q.id);
    const foe = (camp && foes.get(camp.id)) || any; // nobody at his side yet: he helps at the other
    if (foe) out.push(...fightOrder(s, q, foe));
    else if (camp) {
      const far = Math.sqrt((camp.gx - kx) ** 2 + (camp.gz - kz) ** 2) || 1;
      const [x, z] = [kx + ((camp.gx - kx) / far) * POST, kz + ((camp.gz - kz) / far) * POST];
      if ((q.ax - x) ** 2 + (q.az - z) ** 2 > 6 ** 2) out.push({ t: 'order', squad: q.id, order: 'move', x, z });
      else if (q.stance !== '' && !q.own) out.push({ t: 'order', squad: q.id, order: 'hold' });
    }
    else if (q.order === 'attack' || q.order === 'charge' || (q.stay && q.stance === '')) out.push({ t: 'order', squad: q.id, order: 'move', x: kx, z: kz + 9 });
    else if (q.stance !== '' && !q.own) out.push({ t: 'order', squad: q.id, order: 'hold' });
  }
  return out;
}

/** The least crowd worth a volley, and how near raiders may be before archers shoot for themselves (m). */
const CROWD_AT = 6;
const TOO_NEAR = 9;
/** 32: how far from the middle of the main building the squads wait for their camp (m). */
const POST = 12;
/** 32: which camp each squad stands against: archers, then pikemen and so on, each kind dealt out so that both sides get their share of men. */
function shareSquads(s: SimState, a: Raid, b: Raid): Map<number, Raid> {
  const out = new Map<number, Raid>();
  const has = new Map([[a.id, 0], [b.id, 0]]);
  for (const q of [...s.squads].sort((p, r) => (p.type < r.type ? -1 : p.type > r.type ? 1 : p.id - r.id))) {
    const to = has.get(a.id)! * b.men <= has.get(b.id)! * a.men ? a : b;
    out.set(q.id, to);
    has.set(to.id, has.get(to.id)! + menIn(s, q));
  }
  return out;
}

/** 9v: what a squad should do about the raiders round it, or nothing to carry on: archers loose volleys at a crowd, pikemen brace for horsemen, knights walk up to bowmen behind their shields, and they and horsemen charge from a run-up; the rest attack. */
function fightOrder(s: SimState, q: Squad, foe: { x: number; z: number }): Command[] {
  const tell = (order: Extract<Command, { t: 'order' }>['order'], x = foe.x, z = foe.z): Command[] => [{ t: 'order', squad: q.id, order, x, z }];
  const near: { u: Unit; d: number }[] = [];
  for (const u of s.units) {
    if ((u.kind !== 'raider' && u.kind !== 'ram') || u.camp >= 0 || u.hp <= 0 || u.up) continue;
    const d = Math.sqrt((u.x - q.ax) ** 2 + (u.z - q.az) ** 2);
    if (d < 40) near.push({ u, d });
  }
  const close = near.reduce((n, o) => Math.min(n, o.d), Infinity);
  if (q.type === 'archer') {
    // The thickest crowd in reach, looked for once in a while; a volley already on it goes on.
    let best = CROWD_AT - 1;
    let at: Unit | null = null;
    const crowd = (x: number, z: number): number => near.reduce((n, o) => n + ((o.u.x - x) ** 2 + (o.u.z - z) ** 2 <= VOLLEY.r ** 2 ? 1 : 0), 0);
    if (close > TOO_NEAR) for (const { u, d } of near) if (d <= VOLLEY.range - 4 && crowd(u.x, u.z) > best) (best = crowd(u.x, u.z)), (at = u);
    if (q.stance === 'volley') return at ? (crowd(q.aimX, q.aimZ) >= CROWD_AT / 2 ? [] : tell('volley', at.x, at.z)) : tell('hold');
    return at ? tell('volley', at.x, at.z) : [];
  }
  if (q.type === 'pike') {
    const horse = near.filter((o) => o.u.role === 'rider' && o.d < 30).length;
    const foot = near.filter((o) => o.u.role !== 'rider' && o.d < 15).length;
    if (horse >= 3 && horse >= foot) return q.stance === 'brace' && !q.own ? [] : tell('brace');
    return q.order === 'attack' ? [] : tell('attack');
  }
  if (q.type === 'knight') {
    const bows = near.filter((o) => o.u.role === 'bow' || o.u.role === 'sling' || o.u.role === 'firebow').length;
    if (bows >= 3 && close > TOO_NEAR) return q.stance === 'shields' && q.order === 'move' ? [] : [...tell('shields'), ...tell('move')];
  }
  if (q.order === 'charge') return [];
  if (close > 7 && close < 22) return tell('charge');
  return q.order === 'attack' ? [] : tell('attack');
}

/** 9k: archers and pikemen in turn; every third squad rides if there are horses for it, or is knights if there's iron. */
function nextSquad(s: SimState): SquadType {
  const n = s.squads.filter((q) => !q.hired).length;
  if (n % 3 === 2) {
    if (s.horses >= 8 && s.iron >= 8) return 'cavalry';
    if (s.iron >= 20) return 'knight';
  }
  return n % 2 ? 'archer' : 'pike'; // 9l: pikemen first: the villagers in the towers do the shooting
}

/** 9g: what the mayor builds up next: a full barracks, a tower under raids, a storehouse when the stores are full, a workshop somebody works at, then the oldest full house. */
function toBuildUp(s: SimState, nearCap: boolean): Building | null {
  if (s.buildings.some((b) => b.up > 0) || s.stone < 80) return null;
  const folk = new Map<number, number>();
  for (const u of s.units) if (u.kind === 'villager' && u.home >= 0) folk.set(u.home, (folk.get(u.home) ?? 0) + 1);
  const rank = (b: Building): number => {
    if (b.kind === 'barracks') return s.squads.filter((q) => q.barracks === b.id).length >= squadsAt(b) ? 0 : -1;
    if (b.kind === 'tower') return raidsOn(s) ? 1 : -1;
    if (b.kind === 'storehouse') return nearCap ? 2 : -1;
    if (b.kind === 'house') return (folk.get(b.id) ?? 0) >= roomIn(b) ? 4 : -1;
    return b.workers.length ? 3 : -1;
  };
  let best: Building | null = null;
  let k = Infinity;
  for (const b of s.buildings) {
    const r = stepProblem(s, b) === null ? rank(b) : -1;
    if (r >= 0 && r < k) (k = r), (best = b);
  }
  return best;
}

/** 9l: days of food in hand before another house while someone forages. */
const FORAGE_DAYS = 2.5;
/** 9l: how far out (tiles) its berry and hunting huts go: further, and their people are still walking home at midnight. */
const FORAGE_FAR = 38;
function buildNext(s: SimState): Command[] {
  const villagers = villagerCount(s);
  // 7i: the villagers' own lamp posts don't hold the mayor back.
  // 9l: nor do outposts and mines a day's walk off, or the town stops growing while they wait for a builder.
  const sites = s.buildings.filter((b) => b.work > 0 && b.kind !== 'lamp' && b.kind !== 'wall' && b.kind !== 'gate' && b.kind !== 'outpost' && b.kind !== 'mine').length;
  const road = nextRoad(s);
  // 8a: towers before anything else once raiders are due, whatever else is going up.
  const tower = s.buildings.some((b) => b.kind === 'tower' && b.work > 0) ? null : towersNext(s);
  if (tower && s.buildings.some((b) => b.kind === 'woodcutter')) {
    const cmds = tower();
    if (cmds.length) return cmds;
  }
  const engine = sites < 2 ? enginesNext(s) : [];
  if (engine.length) return engine;
  const ring = ringNext(s);
  if (ring.length) return ring;
  // One site at a time while the town is small, two once it has hands to spare.
  if (sites >= (villagers >= 10 ? 2 : 1)) return road;
  const wood = woodMap(s);
  const woodcutters = s.buildings.filter((b) => b.kind === 'woodcutter');
  // 9l: not nearer (tried): the road through thick woods fells trees, and that wood pays for the first house.
  const woods = (_x: number, _y: number, cx: number, cy: number, d: number): number => woodInReach(wood, cx, cy) - d * 8;
  const short = woodcutters.length > 0 && woodcutters.every((b) => b.note.startsWith('No trees'));
  const farms = count(s, 'farm');
  const working = (kind: 'quarry' | 'mine', res: Deposit): boolean =>
    s.buildings.some((b) => b.kind === kind && digTiles(s, res, b.x, b.y, BUILDINGS[kind].size).length > 0);
  // 7e: from autumn, keep the winter's firewood in hand before spending wood on houses and stores.
  const warm = s.wood >= firewoodNeed(s, villagers) + 40;
  const nearCap = (['wood', 'stone', 'veg', 'wheat', 'ore', 'coal', 'copper', 'iron', 'weapons', 'wares'] as const).some((r) => s[r] >= capacity(s, r) * 0.85);
  // 7f: raise the main building once the town is ready for the next level and can spare the cost
  // (the winter's firewood kept back): once it has the people for it (15: SEAT.raise's `people`).
  const level = seatLevel(s);
  const next = SEAT.raise[Math.min(3, level + 1)]!;
  const raiseNow = raiseProblem(s) === null && (!raidsOn(s) || count(s, 'tower') > 0) && s.wood >= next.wood + (level ? firewoodNeed(s, villagers) + 40 : 0) && farms > 0 && woodcutters.length > 0;
  const open = (kind: BuildableKind): boolean => lockedBy(s, kind) === null;
  // Big enough for the next level: a second quarry digs for its stone; once the stone and gold
  // are half in hand, houses and stores wait for the wood and more woodcutters cut it.
  const ready = level < 3 && villagers >= next.people;
  const saving = ready && s.stone >= next.stone * (level === 2 ? 0.85 : 0.5) /* 9k: the keep takes years of stone: the town grows meanwhile */ && s.gold >= next.gold / 2;
  const spare = !saving || s.wood >= next.wood + firewoodNeed(s, villagers) + 60;
  // 9k: while the next level still wants stone, only the defences are built up; the houses and workshops wait.
  const up = toBuildUp(s, nearCap);
  const better = up && ready && s.stone < next.stone * 0.9 && up.kind !== 'tower' && up.kind !== 'barracks' ? null : up;
  const lasting = s.buildings.filter((b) => b.work === 0 && b.kind !== 'lamp');
  const uncared = lasting.filter((b) => !hutInReach(s, b));
  const cared = lasting.filter((b) => b.kind !== 'wall').length;
  // 9c: homes no building of a kind reaches yet, and a place that reaches the most of them.
  const homes = homesOf(s).map((h) => h.b);
  const without = (kind: BuildableKind, r: number): Building[] => homes.filter((h) => !s.buildings.some((b) => b.kind === kind && inArea(b, h, b.kind === 'well' || canGrow(b.kind) ? areaOf(b as { kind: GrandKind; grade: number }) : r)));
  const reach = (them: Building[], r: number) => (_x: number, _y: number, cx: number, cy: number, d: number): number => {
    const n = them.filter((h) => (h.x + 1 - cx) ** 2 + (h.y + 1 - cy) ** 2 <= (r - 1.5) ** 2).length;
    return n ? n * 6 - d : -Infinity;
  };
  const dry = without('well', AREA.well);
  const farMine = s.buildings.find((b) => b.kind === 'mine' && b.work === 0 && depositsAt(s, b).length > 0 && !s.buildings.some((o) => (o.kind === 'keep' || o.kind === 'storehouse') && Math.hypot(o.x - b.x, o.y - b.y) < 30));
  const quarry = (): Command[] => buildAt(s, 'quarry', (x, y, _cx, _cy, d) => digTiles(s, 'stone', x, y, 2).length * 4 - d);
  const storeBy = (b: Building): Command[] => buildAt(s, 'storehouse', (_x, _y, cx, cy) => { const d = Math.hypot(cx - b.x - 1, cy - b.y - 1); return d < 12 ? -d : -Infinity; }, true);
  const hunt = (): Command[] => buildAt(s, 'hunter', (x, y, _cx, _cy, d) => { const free = herdsNear(s, x, y).filter((i) => !s.buildings.some((b) => b.kind === 'hunter' && herdsNear(s, b.x, b.y).includes(i))).length; return free && d <= FORAGE_FAR ? free * 20 - d : -Infinity; });
  const gather = (): Command[] => buildAt(s, 'gatherer', (x, y, _cx, _cy, d) => { const n = bushesNear(s, x, y).length; return n < 4 || d > FORAGE_FAR ? -Infinity : n * 4 - d; });
  const farQuarry = s.buildings.find((b) => b.kind === 'quarry' && b.work === 0 && digTiles(s, 'stone', b.x, b.y, 2).length > 0 && !s.buildings.some((o) => (o.kind === 'keep' || o.kind === 'storehouse') && Math.hypot(o.x - b.x, o.y - b.y) < 14));
  const farCutter = woodcutters.find((b) => b.work === 0 && !b.note.startsWith('No trees') && !s.buildings.some((o) => (o.kind === 'keep' || o.kind === 'storehouse') && Math.hypot(o.x - b.x, o.y - b.y) < 20));
  // A house once the stores hold food to the next harvest (9k: or all they can hold). 9l: with someone out foraging, a few days' food is enough.
  const foraging = s.buildings.filter((b) => ((b.kind === 'gatherer' && berriesOut(s)) || b.kind === 'hunter' || b.kind === 'fisher') && b.work === 0 && b.workers.length > 0).length;
  const until = (foraging > 0 || (villagers < 6 && count(s, 'hunter') > 0)) /* 9l: at four people nobody hunted, so it waited for the harvest to house anyone */ && villagers < 8 + foraging * 4 && seasonOf(s.tick) !== 'winter' ? Math.min(FORAGE_DAYS, daysToHarvest(s)) : daysToHarvest(s);
  const crowded = villagers >= housingCap(s) && warm && spare && larderWorth(s) >= Math.min(FOOD_PER_DAY * until * (villagers + VILLAGERS_PER_HOUSE) * SPARE, capacity(s, 'veg') * 0.75);
  const plan: Array<[boolean, () => Command[]]> = [
    [raiseNow, () => [{ t: 'raise' }]],
    // 9k: the first quarry comes straight after the hall: towers, and everything after them, wait for its stone. (15: a camp digs only if it's short of the hall's.)
    [open('quarry') && (level > 0 || s.stone < next.stone) && farms > 0 && woodcutters.length > 0 && !working('quarry', 'stone'), () => quarry()],
    // 28: lost land first, before its workplaces fall to ruin, once the raiders are gone.
    [s.territory && !s.raids.some((r) => !r.done) && s.regions.some((r, i) => !r.claimed && worthBack(s, i)), () => claimNext(s, null)],
    // M6: claim land for ore and stone the town has no claim on.
    [open('mine') && villagers >= 8 && !claimedDeposit(s, 'ore'), () => claimNext(s, 'ore')],
    [!claimedDeposit(s, 'stone') && s.stone < 150, () => claimNext(s, 'hills')],
    [woodcutters.length === 0, () => buildAt(s, 'woodcutter', woods)],
    [farms === 0, () => buildAt(s, 'farm', near)],
    // 9l: deer, then berries, before the first harvest: without them a town sat at six people until autumn. Then room for the next ones.
    [count(s, 'hunter') === 0 && s.wood >= BUILDINGS.hunter.wood + 20, () => hunt()],
    [count(s, 'gatherer') === 0 && s.wood >= BUILDINGS.gatherer.wood && berriesOut(s), () => gather()],
    [crowded && villagers < 14, () => buildAt(s, 'house', inTown(s))],
    // 9k: the woods are a day's walk from the main building, so a storehouse goes up beside the cutters (with raids on, once the quarry pays for it).
    [!!farCutter && s.stone >= BUILDINGS.storehouse.stone && (!raidsOn(s) || working('quarry', 'stone')), () => storeBy(farCutter!)],
    // 9l: a storehouse beside the quarry: its men walked all day with a few stones.
    [!!farQuarry && s.stone >= BUILDINGS.storehouse.stone, () => storeBy(farQuarry!)],
    [farms * FARM_TILES < tilesWanted(villagers), () => buildAt(s, 'farm', openGround(s))],
    // 9b: grain keeps, so once there's a hall the town mills and bakes; a granary for the rest.
    [open('windmill') && villagers >= 14 && warm && spare && count(s, 'windmill') < Math.ceil(villagers / 60), () => buildAt(s, 'windmill', near)],
    [open('bakery') && villagers >= 14 && count(s, 'windmill') > 0 && count(s, 'bakery') < Math.ceil(villagers / 60), () => buildAt(s, 'bakery', inTown(s))],
    [open('granary') && villagers >= 14 && warm && spare && count(s, 'granary') < Math.ceil(villagers / 40), () => buildAt(s, 'granary', near)],
    [villagers >= 8 && warm && count(s, 'gatherer') < Math.ceil(villagers / 40), () => gather()],
    // 9d: a hunter where the deer are, a fisher on the nearest water, and a smokehouse for what they bring.
    [villagers >= 6 && warm && count(s, 'hunter') < Math.ceil(villagers / 40), () => hunt()],
    [villagers >= 9 && warm && count(s, 'fisher') < Math.ceil(villagers / 40), () => buildAt(s, 'fisher', (x, y, _cx, _cy, d) => { const w = waterAt(s, x, y, jettyTurn(s, x, y)); return w && !s.buildings.some((b) => b.kind === 'fisher' && waterAt(s, b.x, b.y, b.turn) === w) ? -d : -Infinity; })],
    [villagers >= 12 && warm && spare && s.buildings.some((b) => (b.kind === 'hunter' || b.kind === 'fisher') && b.work === 0) && count(s, 'smokehouse') < Math.ceil(villagers / 60), () => buildAt(s, 'smokehouse', inTown(s))],
    // 9p: hens first, then pigs, and a byre on open ground once there's a hall.
    [villagers >= 10 && warm && spare && count(s, 'coop') < Math.ceil(villagers / 40), () => buildAt(s, 'coop', near)],
    [villagers >= 14 && warm && spare && count(s, 'pigpen') < Math.ceil(villagers / 60), () => buildAt(s, 'pigpen', near)],
    [open('byre') && villagers >= 14 && warm && spare && count(s, 'byre') < Math.ceil(villagers / 60), () => buildAt(s, 'byre', openGround(s))],
    // 9c: a well for homes without water, then the church, the brewery and the tavern.
    [warm && s.stone >= BUILDINGS.well.stone + (raidsOn(s) ? 20 : 0) && working('quarry', 'stone') && dry.length >= (count(s, 'well') ? 3 : 1), () => buildAt(s, 'well', reach(dry, AREA.well))],
    [open('brewery') && villagers >= 14 && warm && spare && count(s, 'brewery') === 0, () => buildAt(s, 'brewery', inTown(s))],
    [open('tavern') && villagers >= 14 && warm && spare && s.buildings.some((b) => b.kind === 'brewery' && b.work === 0) && without('tavern', AREA.tavern).length >= (count(s, 'tavern') ? 6 : 1), () => buildAt(s, 'tavern', reach(without('tavern', AREA.tavern), AREA.tavern))],
    [open('church') && villagers >= 16 && warm && spare && without('church', AREA.church).length >= (count(s, 'church') ? 8 : 1), () => buildAt(s, 'church', reach(without('church', AREA.church), AREA.church))],
    [open('morgue') && villagers >= 14 && warm && s.dead.length > 0 && count(s, 'morgue') === 0, () => buildAt(s, 'morgue', near)], // 9m
    // 9f: the market in town, the post on open ground by a road, the weaver once there are fields for it.
    [open('market') && villagers >= 14 && warm && spare && count(s, 'market') === 0, () => buildAt(s, 'market', inTown(s))],
    [open('tradepost') && villagers >= 16 && warm && spare && count(s, 'tradepost') === 0, () => buildAt(s, 'tradepost', inTown(s))],
    [open('weaver') && villagers >= 16 && warm && spare && (s.fields.length >= 4 || s.wool > 0) && count(s, 'weaver') === 0, () => buildAt(s, 'weaver', inTown(s))],
    // 9c: from the manor on, a church or tavern that leaves homes out grows into the grand one.
    ...(['church', 'tavern'] as const).map((kind): [boolean, () => Command[]] => {
      const small = s.buildings.find((b) => b.kind === kind && grandProblem(s, b) === null);
      return [!!small && warm && spare && without(kind, AREA[kind]).length > 0, () => [{ t: 'upgrade', x: small!.x, y: small!.y }]];
    }),
    // 9g: one thing at a time is built up, when its stone and wood can be spared.
    [better !== null && villagers >= 10 && warm && spare, () => [{ t: 'upgrade', x: better!.x, y: better!.y }]],
    // 8a: a town under raids lives on wood (towers, and what's burnt or broken), and needs its walls mended early.
    [raidsOn(s) && woodcutters.length < Math.min(6, Math.floor(villagers / 3)), () => buildAt(s, 'woodcutter', woods)],
    [raidsOn(s) && villagers >= 9 && s.raids.length > 0 && count(s, 'builder') === 0, () => buildAt(s, 'builder', inTown(s))],
    [crowded, () => buildAt(s, 'house', inTown(s))],
    [nearCap && warm && spare && count(s, 'storehouse') < 1 + villagers / 12, () => buildAt(s, 'storehouse', inTown(s))],
    [open('quarry') && (!working('quarry', 'stone') || (ready && s.stone < next.stone && count(s, 'quarry') < (level === 2 ? 4 : 2))) && s.stone < Math.max(150, next.stone), quarry],
    [woodcutters.length < 1 + Math.floor(villagers / 10) || short || (!warm && woodcutters.length < 2 + Math.floor(villagers / 8)) || (saving && woodcutters.length < 2 + Math.floor(villagers / 6)), () => buildAt(s, 'woodcutter', woods)],
    // 7p: a builder's hut once there are hands for it, another where enough buildings have none in reach.
    [villagers >= 14 && warm && spare && uncared.length >= (count(s, 'builder') ? 8 : 1) && !s.buildings.some((b) => b.kind === 'builder' && b.work > 0), () => buildAt(s, 'builder', (_x, _y, cx, cy, d) => uncared.filter((b) => (b.x + 1 - cx) ** 2 + (b.y + 1 - cy) ** 2 < (REPAIR.reach - 2) ** 2).length * 4 - d)],
    [villagers >= 14 && warm && spare && count(s, 'builder') > 0 && count(s, 'builder') < Math.floor(cared / 30), () => buildAt(s, 'builder', inTown(s))],
    [open('mine') && villagers >= 10 && !working('mine', 'ore'), () => buildAt(s, 'mine', (x, y, _cx, _cy, d) => digTiles(s, 'ore', x, y, 2).length * 4 - d)],
    [open('smelter') && villagers >= 10 && count(s, 'mine') > 0 && count(s, 'smelter') === 0, () => buildAt(s, 'smelter', inTown(s))],
    [open('smithy') && villagers >= 12 && count(s, 'smelter') > 0 && count(s, 'smithy') === 0, () => buildAt(s, 'smithy', inTown(s))],
    // 9e: a storehouse by a mine far from the others: from the seams to the keep is a day's walk.
    [!!farMine && warm && spare, () => storeBy(farMine!)],
    // 9e: a mine on every other kind of seam it holds land on, and the workshop that uses it.
    ...(['coal', 'copper', 'goldore'] as const).flatMap((ore, i): [boolean, () => Command[]][] => {
      const shop = (['forge', 'coppersmith', 'mint'] as const)[i]!;
      const hands = [16, 18, 20][i]!;
      return [
        [open('mine') && villagers >= hands && warm && spare && count(s, 'smithy') > 0 && claimedDeposit(s, ore) && !working('mine', ore), () => buildAt(s, 'mine', (x, y, _cx, _cy, d) => { const n = digTiles(s, ore, x, y, 2).length; return n ? n * 4 - d : -Infinity; })],
        [open(shop) && villagers >= hands && warm && spare && working('mine', ore) && count(s, shop) === 0, () => buildAt(s, shop, inTown(s))],
      ];
    }),
    // 9e: more land for coal, copper and gold, one at a time.
    [villagers >= 22 && warm && spare && count(s, 'smithy') > 0 && (['coal', 'copper', 'goldore'] as const).some((o) => !claimedDeposit(s, o)), () => claimNext(s, (['coal', 'copper', 'goldore'] as const).find((o) => !claimedDeposit(s, o))!)],
    [raidsOn(s) && open('barracks') && villagers >= 12 && s.weapons >= 4 && count(s, 'barracks') < 1 + Math.floor(villagers / 40), () => buildAt(s, 'barracks', inTown(s))],
    [raidsOn(s) && open('stable') && villagers >= 24 && warm && spare && s.gold >= 180 && s.squads.length >= 2 && count(s, 'stable') === 0, () => buildAt(s, 'stable', near)], // 9k
  ];
  for (const [want, make] of plan) {
    if (!want) continue;
    const cmds = make();
    if (cmds.length) return [...cmds, ...road];
    // M6: it wanted something and found no room for it: claim more land.
    const more = claimNext(s, null);
    if (more.length) return [...more, ...road];
  }
  return road;
}
