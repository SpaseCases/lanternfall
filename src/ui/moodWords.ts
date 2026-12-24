// 9c: what the happiness panel says: every part of the score with its points and how to raise it.
// Pure, so the tests read it.

import { HOUSES } from '../data/houses.ts';
import { nobleLift } from '../sim/noble.ts';
import { ALE, AREA, GRAND, MOOD, MOOD_PARTS, TAXES, TAX_NAMES, type MoodPart } from '../sim/config.ts';
import { seasonOf } from '../sim/clock.ts';
import { areaOf, type GrandKind } from '../sim/grand.ts';
import { low } from './repairWords.ts';
import { blessed } from '../sim/burials.ts';
import { foodKinds, homesOf, inArea, moodNow, taverns } from '../sim/happiness.ts';
import type { BuildingKind } from '../sim/config.ts';
import type { Building, SimState } from '../sim/types.ts';

export const PART_NAME: Record<MoodPart, string> = {
  food: 'Food variety', water: 'Water', church: 'Church', tavern: 'Tavern', wares: 'Copper wares', burials: 'Burials', homes: 'Better homes', warmth: 'Warmth', safety: 'Safety', streets: 'Lit streets', taxes: 'Taxes',
};

export const moodWord = (score: number): string => (score > MOOD.high ? 'happy' : score >= MOOD.low ? 'content' : score >= MOOD.leave ? 'unhappy' : 'miserable');

/** What the score does to the town today. */
export function moodDoes(s: SimState): string {
  const { score, low } = s.mood;
  if (score > MOOD.high) return 'Work goes 15% faster and settlers come sooner.';
  if (score >= MOOD.low) return `Work goes at its usual pace. Above ${MOOD.high} it is faster, below ${MOOD.low} slower.`;
  if (score >= MOOD.leave) return `Work goes 15% slower. Below ${MOOD.leave} for ${MOOD.days} days, people leave.`;
  const left = MOOD.days - low;
  return left > 0 ? `Work goes 15% slower, and people start leaving in ${left} ${left === 1 ? 'day' : 'days'}.` : 'Work goes 15% slower, and one villager leaves every morning.';
}

export interface MoodRow {
  part: MoodPart;
  name: string;
  points: number;
  most: number;
  /** How to raise it, or that it's all there. */
  tip: string;
}

/** How to reach more homes: a grand one serves further. */
const more = (s: SimState, kind: GrandKind): string => (s.buildings.some((b) => b.kind === kind && b.grade === 0) ? `make it a ${low(GRAND[kind].name)}, or build another` : 'build another');

function tipFor(s: SimState, part: MoodPart, points: number, most: number): string {
  const up = (k: BuildingKind): boolean => s.buildings.some((b) => b.kind === k && b.work === 0);
  const idle = (k: BuildingKind): boolean => s.buildings.some((b) => b.kind === k && b.work === 0 && b.workers.length === 0);
  const coming = (k: BuildingKind): boolean => !up(k) && s.buildings.some((b) => b.kind === k);
  if (points >= most) return part === 'warmth' && seasonOf(s.tick) !== 'winter' ? 'Nobody is cold. In winter homes need firewood' : 'All it can be';
  switch (part) {
    case 'food': return `${foodKinds(s)} kinds in store (${MOOD.kinds} is plenty): vegetables, bread, berries, meat, fish`;
    case 'water': return up('well') ? `Some homes are over ${AREA.well} tiles from a well` : 'Build a well near the homes';
    case 'church': return coming('church') ? 'The church is being built' : !up('church') ? 'Build a church' : idle('church') ? 'The church has no priest: free a villager' : `Some homes are out of the church's reach: ${more(s, 'church')}`;
    case 'tavern': {
      if (coming('tavern')) return 'The tavern is being built';
      if (!up('tavern')) return 'Build a tavern, and a brewery to make its ale';
      const rooms = taverns(s);
      if (rooms.every((t) => t.pours)) return `Some homes are out of a tavern's reach: ${more(s, 'tavern')}`;
      if (rooms.some((t) => !t.pours && !t.b.workers.length)) return 'A tavern has no keeper: free a villager';
      return s.ale > 0 ? 'A tavern is waiting for its keeper to fetch ale' : up('brewery') ? 'No ale: the brewery needs barley from a field' : 'No ale: build a brewery and grow barley';
    }
    case 'wares': return coming('coppersmith') ? 'The coppersmith is being built' : up('coppersmith') ? (idle('coppersmith') ? 'The coppersmith has no worker: free a villager' : s.buildings.find((b) => b.kind === 'coppersmith' && b.note)?.note || 'Homes use more copper wares than are made') : 'Mine copper and build a coppersmith';
    case 'burials': return coming('morgue') ? 'The morgue is being built' : !up('morgue') ? 'Bodies lie unburied near the homes: build a morgue' : idle('morgue') ? 'Bodies lie unburied, and the morgue has no worker: free a villager' : s.buildings.find((b) => b.kind === 'morgue' && b.note)?.note || 'The dead are being brought in';
    case 'homes': return 'Click a house to build it up: a cottage is happier than a hut, a stone house happiest';
    case 'warmth': return s.wood < 10 ? 'No firewood left: cut wood' : 'Some homes have no firewood of their own: free hands carry it';
    case 'safety': return `A closed ring of walls round the homes, and a tower or barracks within ${AREA.guard} tiles`;
    case 'streets': return s.roads.length ? 'Dark roads beside homes: put up lamp posts' : 'Lay roads by the homes and light them';
    case 'taxes': return `${TAXES[s.tax]} gold a villager each day. Click the main building to lower them`;
  }
}

export function moodRows(s: SimState): MoodRow[] {
  const { parts } = moodNow(s);
  return MOOD_PARTS.map((part) => ({ part, name: PART_NAME[part], points: parts[part], most: MOOD.parts[part], tip: tipFor(s, part, parts[part], MOOD.parts[part]) }));
}

/** The line under the score: what tomorrow brings, and why a small town scores more than its parts. */
export function moodNext(s: SimState): string {
  const now = moodNow(s);
  const sum = Math.round(MOOD_PARTS.reduce((a, p) => a + now.parts[p], 0));
  const next = now.score === s.mood.score ? '' : `As things stand, ${now.score} tomorrow. `;
  const grave = blessed(s);
  const lift = (grave ? `The dead were laid to rest by the church: ${grave} more for now. ` : '') // 9m
    + s.town.lifts.filter((l) => l.until > s.tick).map((l) => `${l.why}: ${l.n > 0 ? `${l.n} more` : `${-l.n} less`} for now. `).join('') // 9t
    + (nobleLift(s) ? `${HOUSES[s.noble.id!].name}: ${nobleLift(s)} more. ` : ''); // 9j
  return next + lift + (now.least > sum ? `A small town is content with little: at least ${now.least} now, less as it grows to ${MOOD.small.to} people.` : '');
}

export const taxLabel = (level: number): string => `${TAX_NAMES[level]![0]!.toUpperCase()}${TAX_NAMES[level]!.slice(1)}: ${TAXES[level]} gold`;

/** What a well, church or tavern does where it stands ('' for the rest). */
export function servesSays(s: SimState, b: Building): string {
  if (b.kind !== 'well' && b.kind !== 'church' && b.kind !== 'tavern') return '';
  const homes = homesOf(s);
  const n = homes.filter((h) => inArea(b, h.b, areaOf(b as { kind: GrandKind; grade: number }))).length;
  const room = b.kind === 'tavern' ? taverns(s).find((t) => t.b === b) : null;
  return `Reaches ${n} of ${homes.length} homes.${room ? ` Pours ${room.need} ale a day; ${Math.floor(b.held * ALE.cask)} in the cellar.` : ''}`;
}
