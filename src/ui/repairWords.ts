// 7p: what the panel says about a building's condition, its repairs and rubble. No DOM here, so tests can read it.

import { handsIn } from '../sim/towerCrew.ts';
import { REPAIR, type BuildingKind } from '../sim/config.ts';
import { isLost, onLostLand } from '../sim/lostLand.ts';
import { grandOf } from '../sim/grand.ts';
import { condition, hutInReach, needsRepair, ruinPrice, workSpeed } from '../sim/repairs.ts';
import type { Building, Ruin, SimState } from '../sim/types.ts';
import { maxHp } from '../sim/walls.ts';
import { nextStep, stepOf } from '../sim/upgrades.ts';

/** What the player calls each building (the build bar's names too). */
export const BUILDING_NAMES: Record<Exclude<BuildingKind, 'keep'> | 'stonewall', string> = {
  house: 'House',
  farm: 'Farmhouse',
  gatherer: "Gatherer's hut",
  hunter: 'Hunting hut',
  fisher: 'Fishing hut',
  smokehouse: 'Smokehouse',
  coop: 'Chicken coop',
  pigpen: 'Pigpen',
  byre: 'Byre',
  windmill: 'Windmill',
  bakery: 'Bakery',
  granary: 'Granary',
  well: 'Well',
  church: 'Church',
  brewery: 'Brewery',
  tavern: 'Tavern',
  morgue: 'Morgue',
  woodcutter: 'Woodcutter',
  forester: 'Forester',
  builder: "Builder's hut",
  quarry: 'Quarry',
  mine: 'Mine',
  storehouse: 'Storehouse',
  smelter: 'Smelter',
  smithy: 'Smithy',
  forge: 'Forge',
  coppersmith: 'Coppersmith',
  mint: 'Mint',
  weaver: "Weaver's",
  market: 'Market square',
  tradepost: 'Trading post',
  wall: 'Palisade',
  stonewall: 'Stone wall',
  gate: 'Gate',
  tower: 'Archer tower',
  stairtower: 'Stair tower',
  enginetower: 'Engine tower',
  outpost: 'Outpost',
  barracks: 'Barracks',
  stable: 'Stable',
  scoutpost: 'Scout post',
  lamp: 'Lamp post',
};
const SEATS = ['Camp', 'Hall', 'Manor', 'Keep'];

export function nameOf(s: SimState, b: Pick<Building, 'kind' | 'grade'>): string {
  if (b.kind === 'keep') return s.territory ? SEATS[Math.max(0, Math.min(3, b.grade))]! : 'Keep';
  if (b.grade === 1 && b.kind === 'wall') return BUILDING_NAMES.stonewall;
  if (b.grade === 1 && b.kind === 'gate') return 'Gatehouse';
  if (b.kind === 'house' && !b.grade) return 'Hut'; // 9g
  return grandOf(b)?.name ?? stepOf(b)?.name ?? BUILDING_NAMES[b.kind];
}

const raided = (s: SimState): boolean => s.raids.some((r) => !r.done && r.near);
const coming = (s: SimState, b: Building): number => s.units.filter((u) => u.kind === 'villager' && u.dest === b.id && (u.task === 'toRepair' || u.task === 'repair')).length;
export const low = (name: string): string => name[0]!.toLowerCase() + name.slice(1);

/** Whether 'Repair this first' does anything here (`setFirst`'s rule). */
export const canFirst = (b: Building): boolean => b.work === 0 && b.kind !== 'lamp' && (b.first || b.hp < maxHp(b));

/** Its condition, and what that does to it. */
export function conditionSays(b: Building): string {
  if (b.fire > 0) return `On fire! Condition ${Math.round(condition(b) * 100)}%`;
  if (b.work > 0) return 'Being built';
  if (b.up > 0) return `The builders are making it a ${low(nextStep(b)!.name)}; it carries on meanwhile`; // 9g
  const pc = Math.round(condition(b) * 100);
  const speed = Math.round(workSpeed(b) * 100);
  return `Condition ${pc}%${b.workers.length && speed < 100 ? `: work goes at ${speed}% speed` : ''}`;
}

/** Who is seeing to it, in a few words ('' when it needs nobody). */
export function repairSays(s: SimState, b: Building): string {
  if (b.fire > 0) {
    // 7r
    const men = s.lines.find((l) => l.b === b.id)?.men.length ?? 0;
    return men ? `${men} villager${men === 1 ? ' is' : 's are'} passing buckets.` : 'Nobody can get to it with water.';
  }
  if (b.work > 0 || b.kind === 'lamp' || isLost(s, b)) return ''; // 28: its note says whose land it is
  if (coming(s, b)) return 'A builder is on it.';
  if (!needsRepair(b)) return b.hp < maxHp(b) ? `Builders start on it below ${Math.round((['wall', 'gate', 'tower', 'stairtower', 'enginetower'].includes(b.kind) ? REPAIR.defenceBelow : REPAIR.below) * 100)}%.` : '';
  if (!hutInReach(s, b)) return "No builder's hut in reach: nobody repairs it.";
  return raided(s) ? 'Builders wait for the raid to end.' : 'Waiting for a builder.';
}

/** What a hut's own builders are at. */
export function hutSays(s: SimState, hut: Building): string {
  if (hut.work > 0) return '';
  if (!hut.workers.length) return 'Nobody works here.';
  if (hut.note) return hut.note;
  for (const u of s.units) {
    if (!hut.workers.includes(u.id)) continue;
    const at = s.buildings.find((b) => b.id === u.dest);
    if (at && (u.task === 'toRepair' || u.task === 'repair')) return `Repairing: ${low(nameOf(s, at))}.`;
    if (at && (u.task === 'toSite' || u.task === 'build')) return `Building: ${low(nameOf(s, at))}.`;
  }
  return 'All is in good repair.';
}

/** 9l: who is up in an archer tower. */
export function crewSays(s: SimState, b: Building): string {
  const h = handsIn(s, b);
  if (h.archers) return `${h.archers} archer${h.archers > 1 ? 's' : ''} up: it shoots further, and they shoot their own bows.`;
  if (h.villagers) return `${h.villagers} villager${h.villagers > 1 ? 's' : ''} up: it shoots, slowly.`;
  return s.units.some((u) => u.post === b.id) ? 'Villagers are on their way up.' : 'Nobody is up: it shoots nothing. Two villagers climb it when raiders come.';
}

export function ruinSays(s: SimState, r: Ruin): string {
  const p = ruinPrice(s, r);
  const price = [p.wood && `${p.wood} wood`, p.stone && `${p.stone} stone`].filter(Boolean).join(', ');
  return `Rebuilding costs ${price}. ${onLostLand(s, r) ? 'Nobody rebuilds it until an outpost makes the land yours again.' : !hutInReach(s, r) ? "No builder's hut in reach: nobody rebuilds it." : raided(s) ? 'Builders wait for the raid to end.' : s.wood >= p.wood && s.stone >= p.stone ? 'Waiting for a builder.' : 'Builders wait until the stores have that.'}`;
}
