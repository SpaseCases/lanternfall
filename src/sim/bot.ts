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

import { AREA, BUILDINGS, DAY_TICKS, DAYS_PER_SEASON, FIELD, FIREWOOD_PER_DAY, FOOD_PER_DAY, GRID, GROUND, PASTURE, RAID_WARNING, REPAIR, RESERVE, SEAT, TILE, VILLAGERS_PER_HOUSE, WOOD_REACH, raidPlan, type BuildableKind, type Deposit, type Tradable } from './config.ts';
import { buildProblem } from './build.ts';
import { seasonOf, tickAt } from './clock.ts';
import { bushesNear } from './berries.ts';
import { herdsNear, jettyTurn, waterAt } from './wildlife.ts';
import { gravesLeft, isLaid, yardPlan } from './yards.ts';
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
import { roadMask, roadPlan } from './roads.ts';
import { landBlocked } from './field.ts';
import { capacity } from './stores.ts';
import type { Building, Command, SimState } from './types.ts';
import { claimProblem, regionAt, valleyOf } from './territory.ts';
import { standing } from './warlords.ts';
import { scoutBound } from './scouts.ts';
import { areaOf, canGrow, grandProblem, type GrandKind } from './grand.ts';
import { lockedBy, raiseProblem, regionCap, regionsHeld, seatLevel } from './seat.ts';
import type { RegionKind } from './config.ts';
import { roomIn, squadsAt, stepProblem } from './upgrades.ts';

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
      if (!hasLane(s, x, y, size)) continue;
      const problem = buildProblem(s, kind, x, y);
      if (problem && problem !== 'noRoad') continue;
      if (problem) {
        // It lays the road itself, if the road can end there.
        const [ex, ey] = roadEnd(keep, x, y, size);
        if (landBlocked(s)[tileIndex(ex, ey)] || isLaid(s, tileIndex(ex, ey))) continue;
      }
      const v = score(x, y, cx, cy, d);
      if (v > bestScore) {
        bestScore = v;
        best = [x, y];
      }
    }
  }
  return best;
}

function buildAt(s: SimState, kind: BuildableKind, score: Parameters<typeof place>[2], anywhere = false): Command[] {
  const at = place(s, kind, score, anywhere);
  if (!at) return [];
  const [x, y] = at;
  const road = buildProblem(s, kind, x, y) === 'noRoad' ? roadTo(s, x, y, BUILDINGS[kind].size) : [];
  return [...road, { t: 'build', kind, x, y }];
}

const near = (_x: number, _y: number, _cx: number, _cy: number, d: number): number => -d;

/** Where the road from the keep's south door meets a footprint: the nearest tile along one of its sides (never a corner). */
function roadEnd(keep: Building, x: number, y: number, size: number): [number, number] {
  const tx = Math.max(x - 1, Math.min(x + size, keep.x + 1));
  const beside = tx < x || tx >= x + size;
  return [tx, beside ? Math.max(y, Math.min(y + size - 1, keep.y + 3)) : Math.max(y - 1, Math.min(y + size, keep.y + 3))];
}

/** A road from the keep's south door to a footprint's nearest side, as two straight drags. */
function roadTo(s: SimState, x: number, y: number, size: number): Command[] {
  const keep = keepOf(s);
  if (!keep) return [];
  const doorX = keep.x + 1;
  const doorY = keep.y + 3;
  const [tx, ty] = roadEnd(keep, x, y, size);
  const a = roadPlan(s, doorX, doorY, tx, doorY).length + roadPlan(s, tx, doorY, tx, ty).length;
  if (!a) return [];
  return [
    { t: 'road', x0: doorX, y0: doorY, x1: tx, y1: doorY },
    { t: 'road', x0: tx, y0: doorY, x1: tx, y1: ty },
  ];
}

/** A finished building whose road isn't laid yet (one a call). */
function nextRoad(s: SimState): Command[] {
  const mask = roadMask(s);
  for (const b of s.buildings) {
    if (b.work > 0 || b.kind === 'keep' || b.kind === 'wall' || b.kind === 'gate' || b.kind === 'tower' || b.kind === 'stairtower' || b.kind === 'enginetower') continue;
    const size = BUILDINGS[b.kind].size;
    // Already reached by a road on any side?
    let touched = false;
    for (let ty = b.y - 1; ty <= b.y + size && !touched; ty++) {
      for (let tx = b.x - 1; tx <= b.x + size && !touched; tx++) {
        if (inGrid(tx, ty) && mask[tileIndex(tx, ty)]) touched = true;
      }
    }
    if (!touched) {
      const cmds = roadTo(s, b.x, b.y, size);
      if (cmds.length) return cmds;
    }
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
const tilesWanted = (villagers: number): number => Math.ceil((villagers + 5) * TILES_EACH);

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
    if (s.buildings.some((b) => b.kind === 'brewery' && b.work === 0) && s.fields.length >= 3 && s.fields.filter((f) => f.crop === 'barley').length < Math.ceil(s.fields.length / 6)) {
      const f = s.fields.find((o) => o.grown === 0 && o.crop !== 'barley' && o.crop !== 'flax');
      if (f) return [{ t: 'crop', id: f.id, crop: 'barley' }];
    }
    // 9f: and one in eight for the weaver.
    if (s.buildings.some((b) => b.kind === 'weaver' && b.work === 0) && s.fields.length >= 4 && s.fields.filter((f) => f.crop === 'flax').length < Math.ceil(s.fields.length / 8)) {
      const f = s.fields.find((o) => o.grown === 0 && o.crop === 'veg');
      if (f) return [{ t: 'crop', id: f.id, crop: 'flax' }];
    }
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

/** M6: the next step of claiming a region (a kind it needs first, else the nearest to the keep). */
function claimNext(s: SimState, want: RegionKind | Deposit | null): Command[] {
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
    const d = (reg.hx - keep.x) ** 2 + (reg.hy - keep.y) ** 2 - (want && (reg.kind === want || has.has(reg.id)) ? 1e6 : 0);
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

/**
 * Jobs go to every woodcutter before any quarry, so a small town with three or four of them digs no
 * stone at all. With the wood for the next level in hand (and the winter's), stone still short and
 * the quarry empty, the newest manned woodcutter's hands go to the stone, until either changes.
 */
function shiftHands(s: SimState, spareWood: number, stoneWanted: number): Command[] {
  const cutters = s.buildings.filter((b) => b.kind === 'woodcutter' && b.work <= 0);
  const off = cutters.filter((b) => b.staff === 0);
  if (off.length && (s.wood < spareWood - 40 || s.stone >= stoneWanted)) return off.map((b) => ({ t: 'staff', id: b.id, n: BUILDINGS.woodcutter.workers }));
  const idle = s.buildings.some((b) => b.kind === 'quarry' && b.work <= 0 && !b.workers.length && digTiles(s, 'stone', b.x, b.y, BUILDINGS.quarry.size).length > 0);
  const manned = cutters.filter((b) => b.workers.length > 0);
  if (!idle || off.length || manned.length < 2 || s.wood < spareWood || s.stone >= stoneWanted) return [];
  return [{ t: 'staff', id: manned[manned.length - 1]!.id, n: 0 }];
}

/** What the bot mayor does now. */
export function botCommands(s: SimState): Command[] {
  if (s.outcome !== 'playing') return [];
  const next = SEAT.raise[Math.min(3, seatLevel(s) + 1)]!;
  const hands = shiftHands(s, next.wood + firewoodNeed(s, villagerCount(s)) + 40, seatLevel(s) < 3 ? next.stone : 0);
  // 7p: a small town can spare one builder a hut; the quarry needs the other's hands.
  const crew = villagerCount(s) < 30 ? 1 : BUILDINGS.builder.workers;
  const builders: Command[] = s.buildings.filter((b) => b.kind === 'builder' && b.staff !== crew).map((b) => ({ t: 'staff', id: b.id, n: crew }));
  // 9b: one baker until the town is big.
  for (const b of s.buildings) if (b.kind === 'bakery' && b.staff !== crew) builders.push({ t: 'staff', id: b.id, n: crew });
  return [...hands, ...builders, ...allHands(s), ...tillage(s), ...graveyard(s), ...herding(s), ...trading(s), ...choosing(s), ...muster(s), ...buildNext(s)];
}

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
  const want: [Tradable, number | null, number | null][] = [['cloth', 0, null], ['wares', 10, null], ['wood', spare, null], ['stone', spare, null], ['veg', null, hungry ? need : null], ['bread', null, hungry ? need : null]];
  for (const [good, above, below] of want) {
    const o = s.trade.orders.find((q) => q.good === good);
    if ((o?.above ?? null) !== above || (o?.below ?? null) !== below) return [{ t: 'tradeOrder', good, above, below }];
  }
  return [];
}

/** 8a: a small town under raids can't spare anyone: one hand free, and farmers go cutting wood while the fields lie fallow or the stores are full. */
function allHands(s: SimState): Command[] {
  if (!raidsOn(s)) return [];
  const out: Command[] = [];
  const free = villagerCount(s) < 14 ? 1 : RESERVE;
  if (s.reserve !== free) out.push({ t: 'reserve', n: free });
  const full = larderWorth(s) >= FOOD_PER_DAY * daysToHarvest(s) * villagerCount(s) * 1.5;
  for (const b of s.buildings) {
    if (b.kind !== 'farm' || b.work > 0) continue;
    const n = seasonOf(s.tick) === 'winter' || full ? 0 : BUILDINGS.farm.workers;
    if (b.staff !== n) out.push({ t: 'staff', id: b.id, n });
  }
  return out;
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
const BOT_AHEAD = 0.9 * DAY_TICKS + RAID_WARNING;

/** 8a: archer towers in a close ring round the main building, one for every few men expected. */
function towersNext(s: SimState): (() => Command[]) | null {
  if (!raidsOn(s)) return null;
  const towers = s.buildings.filter((b) => b.kind === 'tower');
  const want = Math.min(14, Math.ceil(threat(s) / 2.6));
  if (towers.length >= want || s.wood < BUILDINGS.tower.wood || s.stone < BUILDINGS.tower.stone) return null;
  // Apart from each other, near enough that they cover the keep's doors.
  return () => buildAt(s, 'tower', (_x, _y, cx, cy, d) => {
    let gap = 9;
    for (const b of towers) gap = Math.min(gap, Math.abs(b.x + 0.5 - cx) + Math.abs(b.y + 0.5 - cy));
    return d > 11 ? -Infinity : gap - Math.abs(d - 5.5) * 1.5;
  });
}

/** 8a: squads: archers, then pikemen, while there are weapons and hands; they stand by the main building and go for raiders who come near it. */
function muster(s: SimState): Command[] {
  const keep = keepOf(s);
  if (!raidsOn(s) || !keep) return [];
  const out: Command[] = [];
  const men = s.units.filter((u) => u.kind === 'soldier').length;
  const room = s.buildings.reduce((n, b) => n + (b.kind === 'barracks' && b.work <= 0 ? squadsAt(b) : 0), 0);
  const wanted = s.squads.reduce((a, q) => a + q.want, 0);
  if (s.squads.length < room && s.weapons >= 4 && wanted + 8 <= (villagerCount(s) + men) * 0.45) out.push({ t: 'recruit', barracks: -1, type: s.squads.length % 2 ? 'pike' : 'archer', size: 8 });
  const [kx, kz] = [(keep.x + 1.5) * TILE, (keep.y + 1.5) * TILE];
  let foe: { x: number; z: number } | null = null;
  let bd = 40 ** 2;
  for (const u of s.units) {
    if ((u.kind !== 'raider' && u.kind !== 'ram') || u.camp >= 0 || u.hp <= 0) continue;
    const d = (u.x - kx) ** 2 + (u.z - kz) ** 2;
    if (d < bd) (bd = d), (foe = u);
  }
  for (const q of s.squads) {
    if (q.type === 'archer' || q.state === 'broken') {
      if (q.order === 'hold' || q.order === 'move') continue;
    } else if (foe) {
      if (q.order !== 'charge') out.push({ t: 'order', squad: q.id, order: 'charge', x: foe.x, z: foe.z });
      continue;
    }
    if (q.order === 'charge') out.push({ t: 'order', squad: q.id, order: 'move', x: kx, z: kz + 9 });
  }
  return out;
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

function buildNext(s: SimState): Command[] {
  const villagers = villagerCount(s);
  // 7i: the villagers' own lamp posts don't hold the mayor back.
  const sites = s.buildings.filter((b) => b.work > 0 && b.kind !== 'lamp').length;
  const road = nextRoad(s);
  // 8a: towers before anything else once raiders are due, whatever else is going up.
  const tower = s.buildings.some((b) => b.kind === 'tower' && b.work > 0) ? null : towersNext(s);
  if (tower && s.buildings.some((b) => b.kind === 'woodcutter')) {
    const cmds = tower();
    if (cmds.length) return cmds;
  }
  // One site at a time while the town is small, two once it has hands to spare.
  if (sites >= (villagers >= 10 ? 2 : 1)) return road;
  const wood = woodMap(s);
  const woodcutters = s.buildings.filter((b) => b.kind === 'woodcutter');
  const short = woodcutters.length > 0 && woodcutters.every((b) => b.note.startsWith('No trees'));
  const farms = count(s, 'farm');
  const working = (kind: 'quarry' | 'mine', res: Deposit): boolean =>
    s.buildings.some((b) => b.kind === kind && digTiles(s, res, b.x, b.y, BUILDINGS[kind].size).length > 0);
  // 7e: from autumn, keep the winter's firewood in hand before spending wood on houses and stores.
  const warm = s.wood >= firewoodNeed(s, villagers) + 40;
  const nearCap = (['wood', 'stone', 'veg', 'wheat', 'ore', 'coal', 'copper', 'iron', 'weapons', 'wares'] as const).some((r) => s[r] >= capacity(s, r) * 0.85);
  // 7f: raise the main building once the town is ready for the next level and can spare the cost
  // (the winter's firewood kept back): a hall early, a manor at 8 villagers, the keep at 14.
  const level = seatLevel(s);
  const next = SEAT.raise[Math.min(3, level + 1)]!;
  const raiseNow = raiseProblem(s) === null && villagers >= [raidsOn(s) ? 8 : 0, 8, 14][level]! && s.wood >= next.wood + firewoodNeed(s, villagers) + 40 && farms > 0 && woodcutters.length > 0;
  const open = (kind: BuildableKind): boolean => lockedBy(s, kind) === null;
  // Big enough for the next level: a second quarry digs for its stone; once the stone and gold
  // are half in hand, houses and stores wait for the wood and more woodcutters cut it.
  const ready = level < 3 && villagers >= [0, 8, 14][level]!;
  const saving = ready && s.stone >= next.stone / 2 && s.gold >= next.gold / 2;
  const spare = !saving || s.wood >= next.wood + firewoodNeed(s, villagers) + 60;
  const better = toBuildUp(s, nearCap);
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
  const plan: Array<[boolean, () => Command[]]> = [
    [raiseNow, () => [{ t: 'raise' }]],
    // M6: claim land for ore and stone the town has no claim on.
    [open('mine') && villagers >= 8 && !claimedDeposit(s, 'ore'), () => claimNext(s, 'ore')],
    [!claimedDeposit(s, 'stone') && s.stone < 150, () => claimNext(s, 'hills')],
    [woodcutters.length === 0, () => buildAt(s, 'woodcutter', (_x, _y, cx, cy, d) => woodInReach(wood, cx, cy) - d * 8)],
    [farms === 0, () => buildAt(s, 'farm', near)],
    [farms * FARM_TILES < tilesWanted(villagers), () => buildAt(s, 'farm', openGround(s))],
    // 9b: grain keeps, so once there's a hall the town mills and bakes; a granary for the rest; berries in summer.
    [open('windmill') && villagers >= 14 && warm && spare && count(s, 'windmill') < Math.ceil(villagers / 60), () => buildAt(s, 'windmill', near)],
    [open('bakery') && villagers >= 14 && count(s, 'windmill') > 0 && count(s, 'bakery') < Math.ceil(villagers / 60), () => buildAt(s, 'bakery', inTown(s))],
    [open('granary') && villagers >= 14 && warm && spare && count(s, 'granary') < Math.ceil(villagers / 40), () => buildAt(s, 'granary', near)],
    [villagers >= 8 && warm && count(s, 'gatherer') < Math.ceil(villagers / 40), () => buildAt(s, 'gatherer', (x, y, _cx, _cy, d) => { const n = bushesNear(s, x, y).length; return n < 4 ? -Infinity : n * 4 - d; })],
    // 9d: a hunter where the deer are, a fisher on the nearest water, and a smokehouse for what they bring.
    [villagers >= 7 && warm && count(s, 'hunter') < Math.ceil(villagers / 40), () => buildAt(s, 'hunter', (x, y, _cx, _cy, d) => { const free = herdsNear(s, x, y).filter((i) => !s.buildings.some((b) => b.kind === 'hunter' && herdsNear(s, b.x, b.y).includes(i))).length; return free ? free * 20 - d : -Infinity; })],
    [villagers >= 9 && warm && count(s, 'fisher') < Math.ceil(villagers / 40), () => buildAt(s, 'fisher', (x, y, _cx, _cy, d) => { const w = waterAt(s, x, y, jettyTurn(s, x, y)); return w && !s.buildings.some((b) => b.kind === 'fisher' && waterAt(s, b.x, b.y, b.turn) === w) ? -d : -Infinity; })],
    [villagers >= 12 && warm && spare && s.buildings.some((b) => (b.kind === 'hunter' || b.kind === 'fisher') && b.work === 0) && count(s, 'smokehouse') < Math.ceil(villagers / 60), () => buildAt(s, 'smokehouse', inTown(s))],
    // 9p: hens first, then pigs, and a byre on open ground once there's a hall.
    [villagers >= 10 && warm && spare && count(s, 'coop') < Math.ceil(villagers / 40), () => buildAt(s, 'coop', near)],
    [villagers >= 14 && warm && spare && count(s, 'pigpen') < Math.ceil(villagers / 60), () => buildAt(s, 'pigpen', near)],
    [open('byre') && villagers >= 14 && warm && spare && count(s, 'byre') < Math.ceil(villagers / 60), () => buildAt(s, 'byre', openGround(s))],
    // 9c: a well for homes without water, then the church, the brewery and the tavern.
    [warm && s.stone >= BUILDINGS.well.stone && dry.length >= (count(s, 'well') ? 3 : 1), () => buildAt(s, 'well', reach(dry, AREA.well))],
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
    [raidsOn(s) && woodcutters.length < Math.min(6, Math.floor(villagers / 3)), () => buildAt(s, 'woodcutter', (_x, _y, cx, cy, d) => woodInReach(wood, cx, cy) - d * 8)],
    [raidsOn(s) && villagers >= 9 && s.raids.length > 0 && count(s, 'builder') === 0, () => buildAt(s, 'builder', inTown(s))],
    [villagers >= housingCap(s) && warm && spare && larderWorth(s) >= FOOD_PER_DAY * daysToHarvest(s) * (villagers + VILLAGERS_PER_HOUSE) * SPARE, () => buildAt(s, 'house', inTown(s))],
    [nearCap && warm && spare && count(s, 'storehouse') < 1 + villagers / 12, () => buildAt(s, 'storehouse', inTown(s))],
    [open('quarry') && (!working('quarry', 'stone') || (ready && s.stone < next.stone && count(s, 'quarry') < 2)) && s.stone < Math.max(150, next.stone), () => buildAt(s, 'quarry', (x, y, _cx, _cy, d) => digTiles(s, 'stone', x, y, 2).length * 4 - d)],
    [woodcutters.length < 1 + Math.floor(villagers / 10) || short || (!warm && woodcutters.length < 2 + Math.floor(villagers / 8)) || (saving && woodcutters.length < 2 + Math.floor(villagers / 6)), () => buildAt(s, 'woodcutter', (_x, _y, cx, cy, d) => woodInReach(wood, cx, cy) - d * 8)],
    // 7p: a builder's hut once there are hands for it, another where enough buildings have none in reach.
    [villagers >= 14 && warm && spare && uncared.length >= (count(s, 'builder') ? 8 : 1) && !s.buildings.some((b) => b.kind === 'builder' && b.work > 0), () => buildAt(s, 'builder', (_x, _y, cx, cy, d) => uncared.filter((b) => (b.x + 1 - cx) ** 2 + (b.y + 1 - cy) ** 2 < (REPAIR.reach - 2) ** 2).length * 4 - d)],
    [villagers >= 14 && warm && spare && count(s, 'builder') > 0 && count(s, 'builder') < Math.floor(cared / 30), () => buildAt(s, 'builder', inTown(s))],
    [open('mine') && villagers >= 10 && !working('mine', 'ore'), () => buildAt(s, 'mine', (x, y, _cx, _cy, d) => digTiles(s, 'ore', x, y, 2).length * 4 - d)],
    [open('smelter') && villagers >= 10 && count(s, 'mine') > 0 && count(s, 'smelter') === 0, () => buildAt(s, 'smelter', inTown(s))],
    [open('smithy') && villagers >= 12 && count(s, 'smelter') > 0 && count(s, 'smithy') === 0, () => buildAt(s, 'smithy', inTown(s))],
    // 9e: a storehouse by a mine far from the others: from the seams to the keep is a day's walk.
    [!!farMine && warm && spare, () => buildAt(s, 'storehouse', (_x, _y, cx, cy) => { const d = Math.hypot(cx - farMine!.x - 1, cy - farMine!.y - 1); return d < 12 ? -d : -Infinity; }, true)],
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
