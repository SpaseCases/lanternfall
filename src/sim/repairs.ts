// 7p: wear and repair (owner, 2026-12-21: "you need to build a builders hut to keep stuff maintained").
// - Every finished building but a lamp post loses a little of its hp each dawn, down to half and no
//   further: only raiders destroy things. A run-down workplace works slower; a run-down wall is weaker.
// - The builders of a hut (the `builder` kind) put that right, and raid damage too, within reach of
//   the hut: what the player marked first, then fallen and damaged walls and gates, towers, the rest,
//   nearest first. Nobody else repairs anything, and nothing is repaired near raiders.
// - A wall, gate or tower knocked down leaves a ruin: rubble on free ground (`s.ruins`; the grid
//   stays empty, so anyone walks over it). A builder with the stores to pay for it makes it a site
//   again, at full price. An engine that stood on it is lost.
// Repairs are paid from the stores as they go; parts of a wood or stone wait in `s.owed`.

import { build, buildProblem, lacksRoad } from './build.ts';
import { BUILDINGS, FIRE, GRID, LIGHT, REPAIR, SEAT, STONE_GRADE, TICK_HZ, TILE, UPGRADES, WEAR, type BuildingKind } from './config.ts';
import { nextAt, tileField, villagerField } from './field.ts';
import { buildingAt, buildingCentre, tileIndex, tileOfMetres } from './grid.ts';
import { clearUnder } from './nodes.ts';
import { isLost } from './lostLand.ts';
import { costOf, seatLevel } from './seat.ts';
import { addBuilding } from './state.ts';
import { addToStores } from './stores.ts';
import type { Building, Ruin, SimState, Unit } from './types.ts';
import { onFootprint } from './units.ts';
import { grandOf, toGrand } from './grand.ts';
import { stepsPrice } from './upgrades.ts';
import { maxHp, toStone } from './walls.ts';

type Price = { wood: number; stone: number };

const RUINS: ReadonlySet<BuildingKind> = new Set<BuildingKind>(['wall', 'gate', 'tower', 'stairtower', 'enginetower']);

/** A building's condition, 0 to 1. */
export const condition = (b: Building): number => b.hp / maxHp(b);

const wears = (b: Building): boolean => b.work === 0 && b.kind !== 'lamp';

/** Dawn: every finished building wears a little. One already below the floor (raiders) stays as it is. */
export function wearDown(s: SimState): void {
  for (const b of s.buildings) {
    if (!wears(b)) continue;
    const max = maxHp(b);
    const floor = max * WEAR.floor;
    if (b.hp > floor) b.hp = Math.max(floor, b.hp - max * WEAR.perDay);
  }
}

/** How fast work goes at a building: 1 in good repair, down to WEAR.slowest at half condition and below. */
export function workSpeed(b: Building): number {
  const c = condition(b);
  if (c >= WEAR.slowBelow) return 1;
  return Math.max(WEAR.slowest, 1 - ((WEAR.slowBelow - c) / (WEAR.slowBelow - WEAR.floor)) * (1 - WEAR.slowest));
}

/** Ticks of work at a building in the state it's in. `pace`: how fast its people work (9c: happiness, water). */
export const workTicksAt = (b: Building | null, ticks: number, pace = 1): number => Math.round(ticks / (b ? workSpeed(b) : 1) / pace);

/** What a building is worth new: a full repair costs REPAIR.share of this. */
export function fullPrice(s: SimState, b: Building): Price {
  if (b.kind === 'keep') {
    const l = seatLevel(s);
    return l === 0 ? REPAIR.camp : { wood: SEAT.raise[l].wood, stone: SEAT.raise[l].stone };
  }
  // An outpost's price rises with each one held; its repairs don't.
  if (b.kind === 'outpost') return { wood: BUILDINGS.outpost.wood, stone: BUILDINGS.outpost.stone };
  return defencePrice(s, b);
}

/** The price of a building standing (or fallen) at its place, by its grade. */
function defencePrice(s: SimState, b: { kind: BuildingKind; x: number; y: number; grade: number }): Price {
  if (b.kind === 'keep') return { wood: 0, stone: 0 };
  if (b.kind === 'wall' && b.grade === 1) return { wood: 0, stone: STONE_GRADE.wall.stone };
  const p = costOf(s, b.kind, b.x, b.y);
  const grand = grandOf(b);
  if (grand) return { wood: p.wood + grand.wood, stone: p.stone + grand.stone };
  if (b.kind === 'gate' && b.grade === 1) return { wood: p.wood, stone: p.stone + STONE_GRADE.gate.stone };
  const more = stepsPrice(b); // 9g
  return { wood: p.wood + more.wood, stone: p.stone + more.stone };
}

/** One builder's ticks for a repair from nothing to whole. */
function fullRepairTicks(b: Building): number {
  const secs = b.kind === 'keep' ? REPAIR.maxSeconds : (b.grade === 1 && (b.kind === 'wall' || b.kind === 'gate') ? STONE_GRADE[b.kind].build : (grandOf(b)?.build ?? BUILDINGS[b.kind].build)) * REPAIR.time;
  return Math.max(REPAIR.minSeconds, Math.min(REPAIR.maxSeconds, secs)) * TICK_HZ;
}

/** Does it want a builder: worn past the point they start at, or marked and not whole. */
export function needsRepair(b: Building): boolean {
  if (!wears(b) || b.hp <= 0 || b.fire > 0) return false;
  return b.first ? b.hp < maxHp(b) : condition(b) < (RUINS.has(b.kind) ? REPAIR.defenceBelow : REPAIR.below);
}

/** Room in the stores for a bit more work on something of this price. */
const canPay = (s: SimState, p: Price): boolean => (p.wood === 0 || s.wood >= 1) && (p.stone === 0 || s.stone >= 1);

/** Takes a repair's price from the stores, whole pieces at a time; false (nothing taken) if they're out. */
function pay(s: SimState, p: Price): boolean {
  const wood = s.owed.wood + p.wood;
  const stone = s.owed.stone + p.stone;
  const w = Math.floor(wood);
  const t = Math.floor(stone);
  if (s.wood < w || s.stone < t) return false;
  s.wood -= w;
  s.stone -= t;
  s.owed.wood = wood - w;
  s.owed.stone = stone - t;
  s.stats.repairWood += w;
  s.stats.repairStone += t;
  return true;
}

/** 9n: could the general mend this: finished, standing, not on fire and not whole? */
export const mendable = (b: Building): boolean => wears(b) && b.hp > 0 && b.fire === 0 && b.hp < maxHp(b);
/** 9n: the stores have nothing to mend it with. */
export const mendShort = (s: SimState, b: Building): boolean => !canPay(s, fullPrice(s, b));

/** A second of a builder's work on `b`. False when there's no more to do (whole again) or to pay with. */
export function repairOnce(s: SimState, b: Building): boolean {
  const max = maxHp(b);
  const share = Math.min(1 - b.hp / max, TICK_HZ / fullRepairTicks(b));
  if (share > 0) {
    const p = fullPrice(s, b);
    if (!pay(s, { wood: p.wood * REPAIR.share * share, stone: p.stone * REPAIR.share * share })) return false;
    b.hp = Math.min(max, b.hp + max * share);
  }
  if (b.hp < max - 1e-6) return true;
  b.hp = max;
  b.first = false;
  return false;
}

// ---- Ruins ----

/** The tiles two square footprints share, if any. */
const overlaps = (r: Ruin, x: number, y: number, size: number): boolean => {
  const n = BUILDINGS[r.kind].size;
  return r.x < x + size && x < r.x + n && r.y < y + size && y < r.y + n;
};

/** Raiders knocked `b` down (it's already gone): a defence leaves its rubble. 7r: burnt down, anything leaves its shell. 28: so does a workplace `left` on lost land. */
export function addRuin(s: SimState, b: Building, burnt = false, left = false): void {
  if ((!burnt && !RUINS.has(b.kind)) || b.kind === 'keep' || b.kind === 'lamp' || b.work > 0) return;
  s.ruins.push({ id: b.id, kind: b.kind, x: b.x, y: b.y, grade: b.grade, turn: b.turn, hold: b.hold, torch: b.torch, brazier: b.brazier, burnt, left });
}

/** The ruin whose rubble lies on tile (x, y). */
export function ruinAt(s: SimState, x: number, y: number): Ruin | null {
  return s.ruins.find((r) => overlaps(r, x, y, 1)) ?? null;
}

/** The building's own part of a ruin's price: a burnt shell still has its footings (7r). */
function shellPrice(s: SimState, r: Ruin): Price {
  const p = defencePrice(s, r);
  return r.burnt ? { wood: Math.ceil(p.wood * FIRE.shell), stone: Math.ceil(p.stone * FIRE.shell) } : p;
}

/** What a ruin costs to put up again, its torch and brazier too. */
export function ruinPrice(s: SimState, r: Ruin): Price {
  const p = shellPrice(s, r);
  if (r.torch) p.wood += LIGHT.wallTorch;
  if (r.brazier) {
    p.wood += LIGHT.brazier.wood;
    p.stone += LIGHT.brazier.stone;
  }
  return p;
}

/** Could it be put up again, money aside? (The land may be lost, or something built too close.) */
function ruinBlocked(s: SimState, r: Ruin): boolean {
  const p = buildProblem(s, r.kind, r.x, r.y);
  return p !== null && p !== 'wood' && p !== 'stone' && !lacksRoad(p); // 17: a road cut since is no reason
}

/** Makes a ruin a building site again and pays for it (the caller checked both). */
function rebuild(s: SimState, r: Ruin): Building | null {
  if (r.kind === 'wall') {
    const p = shellPrice(s, r);
    s.wood -= p.wood;
    s.stone -= p.stone;
    addToStores(s, 'wood', clearUnder(s, addBuilding(s, 'wall', r.x, r.y, false, r.turn)));
  } else {
    // `build` takes the whole price: what a shell saves is put in first.
    const full = defencePrice(s, r);
    const p = shellPrice(s, r);
    s.wood += full.wood - p.wood;
    s.stone += full.stone - p.stone;
    if (!build(s, r.kind, r.x, r.y, r.turn, true)) {
      s.wood -= full.wood - p.wood;
      s.stone -= full.stone - p.stone;
      return null;
    }
  }
  const b = buildingAt(s, r.x, r.y)!;
  if (r.grade === 1) {
    if (r.kind === 'gate') s.stone -= STONE_GRADE.gate.stone;
    toStone(b, true);
    const grand = grandOf(r);
    if (grand) {
      s.wood -= grand.wood;
      s.stone -= grand.stone;
      toGrand(b);
    }
  }
  if (UPGRADES[r.kind] && r.grade) {
    // 9g: it goes up again as good as it was.
    const more = stepsPrice(r);
    s.wood -= more.wood;
    s.stone -= more.stone;
    b.grade = r.grade;
    b.hp = b.pathHp = maxHp(b);
  }
  b.hold = r.hold;
  if (r.torch) {
    b.torch = true;
    s.wood -= LIGHT.wallTorch;
  }
  if (r.brazier) {
    b.brazier = true;
    s.wood -= LIGHT.brazier.wood;
    s.stone -= LIGHT.brazier.stone;
  }
  if (r.torch || r.brazier) s.lightRev++;
  s.stats.rebuilt++;
  return b;
}

// ---- The builders ----

/** What the builders of a hut do next: 'repair' or 'site' with its building, or why there's nothing ('' = all is well). */
export type RepairPlan = { do: 'repair' | 'site'; b: Building } | { do: null; note: string };

/** Can this builder walk there? (Not to damage outside a ring with no gate, say.) */
function canReach(s: SimState, u: Unit, what: { b: Building } | { r: Ruin }): boolean {
  const here = tileIndex(tileOfMetres(u.x), tileOfMetres(u.z));
  if ('b' in what) return onFootprint(u, what.b) || nextAt(villagerField(s, what.b, here), here) >= 0;
  const t = tileIndex(what.r.x, what.r.y);
  return t === here || nextAt(tileField(s, t, here), here) >= 0;
}

export function planRepair(s: SimState, u: Unit, hut: Building): RepairPlan {
  // The best there is; if there's no way to it, the next best.
  const cut = new Set<Building | Ruin>();
  for (;;) {
    const got = pickRepair(s, u, hut, cut);
    if ('note' in got) return { do: null, note: got.note || (cut.size ? 'No way to what needs repair: leave a gate or a gap.' : '') };
    if (!canReach(s, u, got)) {
      cut.add('b' in got ? got.b : got.r);
      continue;
    }
    if ('b' in got) return { do: 'repair', b: got.b };
    const site = rebuild(s, got.r);
    return site ? { do: 'site', b: site } : { do: null, note: '' };
  }
}

/** What most needs a builder, leaving out `cut`; or a note on why there's nothing. */
function pickRepair(s: SimState, u: Unit, hut: Building, cut: ReadonlySet<Building | Ruin>): { b: Building } | { r: Ruin } | { note: string } {
  const foes = s.units.filter((o) => (o.kind === 'raider' || o.kind === 'ram') && o.hp > 0);
  const c = buildingCentre(hut);
  const reach2 = (REPAIR.reach * TILE) ** 2;
  const near2 = REPAIR.foes ** 2;
  /** How far it is from the builder (squared), or -1 if it's out of the hut's reach or raiders are about. */
  const far = (x: number, y: number, size: number): number => {
    const px = (x + size / 2) * TILE;
    const pz = (y + size / 2) * TILE;
    if ((px - c.x) ** 2 + (pz - c.z) ** 2 > reach2) return -1;
    if (foes.some((o) => (o.x - px) ** 2 + (o.z - pz) ** 2 < near2)) return -1;
    return (px - u.x) ** 2 + (pz - u.z) ** 2;
  };
  let rank = Infinity;
  let dist = Infinity;
  let pick: { b: Building } | { r: Ruin } | null = null;
  let short = '';
  const offer = (k: number, d: number, price: Price, paid: boolean, what: { b: Building } | { r: Ruin }): void => {
    if (!paid) {
      short ||= price.stone > 0 && s.stone < Math.max(1, 'r' in what ? price.stone : 1) ? 'stone' : 'wood';
      return;
    }
    if (k < rank || (k === rank && d < dist)) (rank = k), (dist = d), (pick = what);
  };
  for (const r of s.ruins) {
    if (cut.has(r)) continue;
    const d = far(r.x, r.y, BUILDINGS[r.kind].size);
    if (d < 0 || ruinBlocked(s, r)) continue;
    const p = ruinPrice(s, r);
    offer(r.kind === 'wall' || r.kind === 'gate' ? 1 : RUINS.has(r.kind) ? 3 : 4, d, p, s.wood >= p.wood && s.stone >= p.stone, { r });
  }
  const taken = new Map<number, number>();
  for (const o of s.units) if (o.kind === 'villager' && (o.task === 'toRepair' || o.task === 'repair')) taken.set(o.dest, (taken.get(o.dest) ?? 0) + 1);
  for (const b of s.buildings) {
    if (cut.has(b) || !needsRepair(b) || isLost(s, b) || (taken.get(b.id) ?? 0) >= (b.first ? REPAIR.handsFirst : 1)) continue;
    const d = far(b.x, b.y, BUILDINGS[b.kind].size);
    if (d < 0) continue;
    const p = fullPrice(s, b);
    offer(b.first ? 0 : b.kind === 'wall' || b.kind === 'gate' ? 2 : RUINS.has(b.kind) ? 4 : 5, d, p, canPay(s, p), { b });
  }
  return (pick as { b: Building } | { r: Ruin } | null) ?? { note: short ? `Waiting for ${short} to repair with.` : '' };
}

/** The 'repairFirst' command: the builders see to this damaged building before anything else (or no longer). */
export function setFirst(s: SimState, id: number, on: boolean): boolean {
  const b = s.buildings.find((o) => o.id === id);
  if (!b || !wears(b) || (on && b.hp >= maxHp(b))) return false;
  b.first = on;
  return true;
}

/** Is a finished hut near enough to look after this building? (For the panel.) */
export function hutInReach(s: SimState, b: Pick<Building, 'kind' | 'x' | 'y'>): boolean {
  const c = buildingCentre(b);
  return s.buildings.some((h) => {
    if (h.kind !== 'builder' || h.work > 0) return false;
    const o = buildingCentre(h);
    return (o.x - c.x) ** 2 + (o.z - c.z) ** 2 <= (REPAIR.reach * TILE) ** 2;
  });
}

/** Tile indices under rubble (villagers' lamp posts keep off them). */
export function ruinTiles(s: SimState): Set<number> {
  const out = new Set<number>();
  for (const r of s.ruins) {
    const n = BUILDINGS[r.kind].size;
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) out.add((r.y + dy) * GRID + r.x + dx);
  }
  return out;
}
