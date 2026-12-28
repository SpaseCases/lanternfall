// 35: the town's story as pages of words, like a chronicle, plain and a little dry: the crest, the worst night, the warlords,
// the general, the end. From the facts story.ts keeps in the state. A town with little to tell gets pages that say so. Pure.

import { HOUSES } from '../data/houses.ts';
import { dayIndex, seasonOf, yearOf } from '../sim/clock.ts';
import { EDGES, LORDS, type LordId } from '../sim/config.ts';
import { villagerCount } from '../sim/economy.ts';
import { harm } from '../sim/story.ts';
import { seatLevel, seatName } from '../sim/seat.ts';
import type { SimState, StoryNight } from '../sim/types.ts';
import { keepOf } from '../sim/grid.ts';

export type PageId = 'crest' | 'night' | 'lords' | 'general' | 'end';
export interface StoryPage { id: PageId; title: string; text: string }
/** How each warlord's story stands at the end. */
export type Fate = 'beaten' | 'held' | 'free' | 'unmet';

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
/** A number as a chronicle writes it: small ones in words. */
export const num = (n: number): string => NUMBERS[n] ?? String(n);
const count = (n: number, one: string, many = `${one}s`): string => `${num(n)} ${n === 1 ? one : many}`;
const cap = (t: string): string => t[0]!.toUpperCase() + t.slice(1);
const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${num(n)} times`);
const list = (a: readonly string[]): string => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const nth = (n: number): string => ORDINALS[n - 1] ?? `${n}th`;
/** "the second winter": a year has one of each season. */
const seasonAt = (tick: number): string => `the ${nth(yearOf(tick))} ${seasonOf(tick)}`;

/** The seat's name; a fallen one was at least a camp. */
const seat = (s: SimState): string => (s.territory ? seatName(keepOf(s) ? seatLevel(s) : 0) : 'keep');
export const daysOf = (s: SimState): number => dayIndex(s.tick) + 1;
/** Winters begun. */
export function wintersOf(s: SimState): number {
  return yearOf(s.tick) - (seasonOf(s.tick) === 'winter' ? 0 : 1);
}
export function ageWords(s: SimState): string {
  const [d, w] = [daysOf(s), wintersOf(s)];
  return `${d} ${d === 1 ? 'day' : 'days'}${w ? `, ${count(w, 'winter')}` : ''}`;
}

/** The worst night there was before the end: none if no raider ever came, or if only the last night is left to tell. */
export const worstOf = (s: SimState): StoryNight | null => s.story.worst;

/** The warlords of this valley (three of the four), in the order they are listed. */
export const lordsOf = (s: SimState): LordId[] => s.story.lords.map((l) => l.id).filter((id) => s.warlords.some((w) => w.id === id));

export function fateOf(s: SimState, id: LordId): Fate {
  const w = s.warlords.find((o) => o.id === id);
  if (w?.beaten) return 'beaten';
  if (w?.at === 'held') return 'held';
  const l = s.story.lords.find((o) => o.id === id)!;
  return l.came || l.taken ? 'free' : 'unmet';
}

/** Who came: "the Hammer", "raiders from the north", "a siege army". */
const foe = (n: StoryNight): string =>
  n.great ? 'the Great Siege' : n.lord ? LORDS[n.lord].name : n.siege ? `a siege army from the ${EDGES[n.edge]}` : `raiders from the ${EDGES[n.edge]}`;

/** What it cost, in a sentence or two; "" when nothing was lost. */
export function costWords(n: StoryNight): string {
  const lost: string[] = [];
  if (n.buildings) lost.push(`${count(n.buildings, 'building')} ${n.burnt >= n.buildings ? 'burned' : n.buildings === 1 ? 'was lost' : 'were lost'}`);
  else if (n.walls && n.gate < 0) lost.push('part of the wall came down');
  const dead = [...(n.people ? [n.people === 1 ? 'one villager' : `${num(n.people)} villagers`] : []), ...(n.soldiers ? [count(n.soldiers, 'soldier')] : [])];
  if (dead.length) lost.push(`${list(dead)} died`);
  if (n.taken) lost.push(`${num(n.taken)} ${n.taken === 1 ? 'was' : 'were'} carried off`);
  if (!lost.length) return '';
  const comma = lost.length > 2 || lost.some((l) => l.includes(' and '));
  return `${cap(comma && lost.length > 1 ? `${lost.slice(0, -1).join(', ')}, and ${lost.at(-1)!}` : list(lost))}.`;
}

function nightPage(s: SimState): StoryPage {
  const n = worstOf(s);
  const last = s.outcome === 'lost' && s.story.now;
  if (!n) return {
    id: 'night', title: last ? 'The quiet days' : 'No worst night',
    text: last ? 'Until the last raid, no raider had come near the town. People slept well, and some forgot to bar their doors.' : 'No raider ever came near the town. There was no worst night, only some colder than others.',
  };
  const title = `The worst ${n.night ? 'night' : 'day'}`;
  const when = `In ${seasonAt(n.tick)}`;
  if (harm(n) === 0) return {
    id: 'night', title,
    text: `${when} ${foe(n)} came, ${num(n.size)} strong, and went away with nothing. ${n.kills ? `The general saw to ${num(n.kills)} of them. ` : ''}If that was the worst of it, the town was lucky, or well built.`,
  };
  const many = !n.lord && !n.great && !n.siege; // raiders are many, an army and a warlord are one
  const came = n.gate >= 0 ? `broke the ${EDGES[n.gate]} gate` : `came with ${many ? `${num(n.size)} axes` : `${num(n.size)} men`}`;
  const general = n.fell ? 'The raiders brought the general down.' : n.kills > 0 ? `The general killed ${count(n.kills, 'raider')}.` : '';
  return { id: 'night', title, text: `${when} ${foe(n)} ${came}. ${[costWords(n), general].filter(Boolean).join(' ')} ${n.night ? 'In the morning the town still stood.' : 'By evening the town still stood.'}` };
}

function crestPage(s: SimState, name: string): StoryPage {
  const h = s.noble.id ? HOUSES[s.noble.id].name : '';
  const n = villagerCount(s);
  const land = s.regions.filter((r) => r.claimed).length;
  const [d, w] = [daysOf(s), wintersOf(s)];
  const stood = `It stood for ${count(d, 'day')}${w ? ` and ${count(w, 'winter')}` : ''}`;
  const grew = land > 1 ? `, and held ${count(land, 'region')} of the valley` : '';
  const now = s.outcome === 'lost' ? '' : ` ${n === 1 ? 'One villager lives' : `${cap(num(n))} villagers live`} there now.`;
  return { id: 'crest', title: name || 'The town', text: `${h ? `${cap(h)} founded it` : 'It was founded'} in the first spring, with a camp and a lantern. ${s.outcome === 'lost' ? stood : stood.replace('stood', 'has stood')}${grew}.${now}` };
}

/** One warlord's lines. */
function lordLine(s: SimState, id: LordId): string {
  const l = s.story.lords.find((o) => o.id === id)!;
  const [name, she] = [cap(LORDS[id].name), LORDS[id].their === 'her' ? 'she' : 'he'];
  const fate = fateOf(s, id);
  if (fate === 'beaten') return `${name} lost ${LORDS[id].their} stronghold, and that was the end of ${LORDS[id].their} raids.`;
  if (fate === 'held') return `${name} ${s.outcome === 'lost' ? 'was in the cells when the town fell' : 'sits in the cells'}.`;
  const out = l.escaped ? `${she} broke out` : l.ransomed ? `${she} was bought back` : l.freed ? `${she} was let go` : '';
  if (l.taken) return `The general took ${LORDS[id].name}${l.taken > 1 ? ` ${times(l.taken)}` : ''}, and ${out}.`;
  return `${name} came ${times(l.came)} and was never caught.`;
}
function lordsPage(s: SimState): StoryPage {
  const here = lordsOf(s);
  const met = here.filter((id) => fateOf(s, id) !== 'unmet');
  if (!here.length) return { id: 'lords', title: 'The warlords', text: 'No warlord held the hills round this valley. The raiders came on their own account.' };
  if (!met.length) return { id: 'lords', title: 'The warlords', text: `${cap(count(here.length, 'warlord'))} held the hills round the valley. None of them ever came to this town, and nobody went to ask why.` };
  // What happened to them first: the beaten, the held, the taken, then who only came.
  const rank = (id: LordId): number => ({ beaten: 0, held: 1, free: s.story.lords.find((l) => l.id === id)!.taken ? 2 : 3, unmet: 4 })[fateOf(s, id)];
  const told = [...met].sort((a, b) => rank(a) - rank(b));
  if (told.length === here.length && told.every((id) => fateOf(s, id) === 'beaten')) return { id: 'lords', title: 'The warlords', text: `${cap(list(here.map((id) => LORDS[id].name)))} each held a stronghold above the valley. The town took all ${num(here.length)}. Their banners make good blankets.` };
  // Those who only came share a sentence.
  const only = told.filter((id) => rank(id) === 3);
  const lines = told.filter((id) => rank(id) < 3).map((id) => lordLine(s, id));
  if (only.length === 1) lines.push(lordLine(s, only[0]!));
  else if (only.length) lines.push(`${cap(list(only.map((id) => LORDS[id].name)))} came and were never caught.`);
  return { id: 'lords', title: 'The warlords', text: lines.join(' ') };
}

function generalPage(s: SimState): StoryPage {
  const { fights, fell } = s.story.general;
  const k = s.general.kills;
  const took = s.story.lords.reduce((n, l) => n + l.taken, 0);
  const did = !k ? '' : `The general killed ${count(k, 'raider')}${fights > 1 ? `, in ${num(fights)} raids` : ''}.`;
  const lords = took ? ` ${cap(count(took, 'warlord'))} went down in a duel.` : '';
  const back = s.general.captive ? 'and still hold their prisoner' : fell > 1 ? 'and each time the town got its general back' : 'and the town got its general back';
  const down = fell ? ` The raiders brought the general down ${times(fell)}, ${back}.` : k ? ' The raiders never once brought the general down.' : '';
  if (!k && !fell && !took) return { id: 'general', title: 'The general', text: 'The general led the people here over the mountains, and after that left the fighting to others. Nobody held it against the general.' };
  return { id: 'general', title: 'The general', text: `${did}${lords}${down}`.trim() };
}

function endPage(s: SimState, name: string): StoryPage {
  if (s.outcome === 'lost') {
    const n = s.story.now;
    const by = n ? cap(foe(n)) : 'The raiders';
    const held = s.story.won >= 0 ? ' It had beaten the Great Siege. It did not have to beat this one.' : '';
    return { id: 'end', title: 'The road again', text: `In ${seasonAt(s.tick)} ${by[0]!.toLowerCase() + by.slice(1)} took the ${seat(s)}, and ${name || 'the town'} was lost.${held} Those who could took what they could carry. Someone lit a lantern and walked in front.` };
  }
  const n = s.stats.raidsSurvived;
  return { id: 'end', title: 'The Great Siege', text: `In ${seasonAt(s.story.won >= 0 ? s.story.won : s.tick)} every raider in the wild came at once. The ${seat(s)} held. It was the ${n <= 10 ? nth(n) : `${n}th`} raid the town had seen off, and in the morning people went back to work.` };
}

/** What stands under his portrait. */
export function fateWords(s: SimState, id: LordId): string {
  const l = s.story.lords.find((o) => o.id === id)!;
  const fate = fateOf(s, id);
  return fate === 'beaten' ? 'beaten' : fate === 'held' ? 'in the cells' : fate === 'unmet' ? 'never came' : l.escaped ? 'broke out' : l.taken ? 'taken, and let go' : 'never caught';
}

/** The whole story, in order. */
export const storyPages = (s: SimState, name: string): StoryPage[] => [crestPage(s, name), nightPage(s), lordsPage(s), generalPage(s), endPage(s, name)];

/** The saved picture's lines under the town's name. */
export function sheetWords(s: SimState, name: string): { title: string; age: string; night: StoryPage; lords: string; end: string } {
  const beaten = s.story.lords.filter((l) => fateOf(s, l.id) === 'beaten' || l.taken).map((l) => LORDS[l.id].name);
  return {
    title: name || 'The town', age: ageWords(s), night: nightPage(s),
    lords: beaten.length ? `Warlords beaten: ${list(beaten)}` : 'No warlord beaten',
    end: s.outcome === 'lost' ? `Fell in ${seasonAt(s.tick)}` : 'Held against the Great Siege',
  };
}
