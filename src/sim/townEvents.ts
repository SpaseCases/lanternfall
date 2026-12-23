// 9t: town events: a small choice a few times a year, to fill the quiet between raids. One comes by day,
// with no raid on and no horn blown, and waits a day in `s.town.card`; unanswered, it takes its last
// choice, which is always free and safe. Which one comes follows from the seed and how many have
// been, not from `s.rng`, so having events on moves nothing else in the town.
//
// An event is a row in EVENTS: when it fits, what it draws up, its words and its choices. The card on
// screen (src/ui/townCard.ts) and the bot mayor both read `choicesOf`.

import { DAYS_PER_SEASON, DAY_TICKS, FIREWOOD_PER_DAY, FOOD_KINDS, GRID, LORDS, MOOD, PRICES, RAID_WARNING, SEASONS, TOWN, type LordId, type Resource, type Tradable } from './config.ts';
import { dayIndex, hourOf, seasonOf } from './clock.ts';
import { homeFor, housingCap, isDawn, villagerCount } from './economy.ts';
import { distAt, UNREACHABLE, villagerField, walkableNear } from './field.ts';
import { generalUnit } from './general.ts';
import { buildingCentre, keepOf, tileCentre } from './grid.ts';
import { eat, eaters, foodOf, GOOD_WORD } from './larder.ts';
import { ticksToNextRaid } from './raids.ts';
import { hash2 } from './rng.ts';
import { addVillager, emit } from './state.ts';
import { addToStores, capacity } from './stores.ts';
import { claimedAt } from './territory.ts';
import type { SimState, TownCard, TownEventId, TownState, Unit } from './types.ts';
import { nextPlan } from './warlords.ts';

export const freshTown = (on: boolean): TownState => ({ on, next: TOWN.first, count: 0, last: [], card: null, sick: [], rest: 0, lifts: [], frost: 0, told: -1, angry: -1, child: null });

export interface Choice {
  label: string;
  /** What it costs and gives, for the card. */
  does: string;
  /** Taken from the town when it's chosen. */
  gold?: number;
  food?: number;
  wood?: number;
  /** Why it can't be chosen now, or null. */
  problem: string | null;
  /** The general has to do it himself, or it makes trouble: the bot mayor leaves these alone. */
  general?: boolean;
  risky?: boolean;
  /** Does it, and says what came of it. */
  act(): string;
}
type Draft = Omit<Choice, 'problem'> & { problem?: string | null };

interface TownEvent {
  title: string;
  fits(s: SimState): boolean;
  /** Fills in the card, and does what has already happened. False: it doesn't fit after all. */
  draw?(s: SimState, c: TownCard, dice: (k: number) => number): boolean | void;
  says(s: SimState, c: TownCard): string;
  /** The last one is the default: free, safe and always open. */
  choices(s: SimState, c: TownCard): Draft[];
}

const folk = (s: SimState): Unit[] => s.units.filter((u) => u.kind === 'villager' && u.hp > 0);
const people = (n: number): string => `${n} ${n === 1 ? 'person' : 'people'}`;
const some = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;
const mood = (n: number, days = TOWN.days): string => `${n > 0 ? '+' : '−'}${Math.abs(n)} happiness for ${some(days, 'day')}`;
const yearDay = (s: SimState): number => dayIndex(s.tick) % (DAYS_PER_SEASON * SEASONS.length);

export function lift(s: SimState, n: number, why: string, days = TOWN.days): void {
  s.town.lifts.push({ n, until: s.tick + days * DAY_TICKS, why });
}
/** What events add to happiness now, or take from it. */
export const townLift = (s: SimState): number => s.town.lifts.reduce((a, l) => a + (l.until > s.tick ? l.n : 0), 0);

/** Is this villager in bed by day: sick, or kept at home with everyone else? */
export const resting = (s: SimState, u: Unit): boolean => s.town.rest > s.tick || s.town.sick.some((q) => q.id === u.id && q.until > s.tick);
const stayHome = (s: SimState, days: number): void => void (s.town.rest = Math.max(s.town.rest, s.tick + Math.round(days * DAY_TICKS)));

function settleIn(s: SimState, n: number): void {
  for (let i = 0; i < n; i++) {
    const u = addVillager(s);
    u.home = homeFor(s, u);
  }
}
/** How many of n newcomers there's no bed for but the main building's floor. */
const onFloor = (s: SimState, n: number): number => Math.max(0, Math.min(n, villagerCount(s) + n - housingCap(s)));

/** A hungry or very unhappy town: the only kind that can lose somebody to a sickness. */
const frail = (s: SimState): string | null => (foodOf(s) < eaters(s) || folk(s).some((u) => u.hunger > 0) ? 'hungry' : s.mood.score < MOOD.low ? 'unhappy' : null);

function sickUntil(s: SimState, days: number, dies = false): void {
  s.town.sick.forEach((q, i) => {
    q.until = s.tick + Math.round(days * DAY_TICKS);
    q.dies = dies && i === 0;
  });
}

/** What a deserter tells of the next raid. */
function plan(s: SimState): string {
  const p = nextPlan(s);
  const hour = `${String(Math.floor(p.hour)).padStart(2, '0')}:00`;
  return `${lordName(p.lord)} comes on day ${p.day + 1} at ${hour} with about ${p.size} men`;
}
const cap = (w: string): string => w[0]!.toUpperCase() + w.slice(1);
const lordName = (l: LordId | ''): string => (l ? cap(LORDS[l].name) : 'A band');
/** The warlord whose band is next, if it's an ordinary raid. */
function nextLord(s: SimState): LordId | '' {
  if (s.nextRaid >= 1e5) return '';
  const p = nextPlan(s);
  return p.siege ? '' : p.lord;
}

/** A tile in the woods on the town's land where a child could be, that people can walk to; or -1. */
function lostAt(s: SimState, dice: (k: number) => number): number {
  const keep = keepOf(s);
  if (!keep) return -1;
  const k = buildingCentre(keep);
  const [near, far] = TOWN.child.far;
  const woods = s.nodes.filter((n) => {
    if (n.kind !== 'tree' || n.left <= 0) return false;
    const x = n.t % GRID;
    const y = Math.floor(n.t / GRID);
    const d = Math.hypot(tileCentre(x) - k.x, tileCentre(y) - k.z);
    return d >= near && d <= far && claimedAt(s, x, y);
  });
  const trunks = new Set([...s.nodes.filter((n) => n.left > 0 || n.sap).map((n) => n.t), ...s.bushes.map((b) => b.t)]);
  for (let i = 0; i < 12 && woods.length; i++) {
    const n = woods[Math.floor(dice(20 + i) * woods.length)]!;
    // Beside the tree, on a tile with no trunk or bush on it.
    const open = [n.t + GRID, n.t + 1, n.t - 1, n.t - GRID].find((t) => !trunks.has(t) && walkableNear(s, t) === t);
    const t = open ?? -1;
    if (t >= 0 && distAt(villagerField(s, keep, t), t) < UNREACHABLE) return t;
  }
  return -1;
}

/** "north-east" of the main building. */
export function sideOf(s: SimState, t: number): string {
  const keep = keepOf(s);
  if (!keep) return 'wild';
  const k = buildingCentre(keep);
  const a = Math.atan2(tileCentre(t % GRID) - k.x, k.z - tileCentre(Math.floor(t / GRID)));
  return ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][(Math.round(a / (Math.PI / 4)) + 8) % 8]!;
}

const WARES_HE_HAS: readonly Tradable[] = ['iron', 'steel', 'weapons', 'steelarms', 'wares', 'coal'];

export const EVENTS: Record<TownEventId, TownEvent> = {
  refugees: {
    title: 'Refugees at the gate',
    fits: (s) => villagerCount(s) >= 4,
    draw: (s, c, dice) => void (c.n = Math.min(TOWN.refugees.most, 2 + Math.floor(dice(1) * 2) + Math.floor(villagerCount(s) / TOWN.refugees.folk))),
    says: (_, c) => `${cap(people(c.n))} fled a burnt village and ask to live here. They have not eaten for days.`,
    choices: (s, c) => {
      const R = TOWN.refugees;
      const floor = onFloor(s, c.n);
      return [
        { label: 'Take them in', does: `${some(c.n, 'new villager')} to feed and house.${floor ? ` No beds for ${floor}: they sleep in the main building until you build.` : ''}`, food: c.n * R.food, act: () => (settleIn(s, c.n), `${cap(people(c.n))} moved in.`) },
        { label: 'Feed them and send them on', does: mood(R.thanks), food: c.n * R.road, act: () => (lift(s, R.thanks, 'Refugees were fed'), 'The refugees went on their way, fed.') },
        { label: 'Turn them away', does: 'Nothing changes.', act: () => 'The refugees went on their way.' },
      ];
    },
  },
  festival: {
    title: 'Harvest festival',
    fits: (s) => villagerCount(s) >= TOWN.festival.folk && yearDay(s) >= 2 * DAYS_PER_SEASON - 1 && seasonOf(s.tick) !== 'winter',
    draw: (s, c) => void (c.n = villagerCount(s)),
    says: () => 'The harvest is coming in, and people want a feast to mark it.',
    choices: (s, c) => {
      const F = TOWN.festival;
      return [
        { label: 'A great feast', does: mood(F.joy), food: c.n * F.feast, act: () => (lift(s, F.joy, 'The harvest feast'), 'The whole town feasted.') },
        { label: 'A small supper', does: mood(F.some), food: c.n * F.supper, act: () => (lift(s, F.some, 'The harvest supper'), 'The town sat down to a harvest supper.') },
        { label: 'Not this year', does: 'Nothing changes.', act: () => 'There was no harvest feast this year.' },
      ];
    },
  },
  merchant: {
    title: 'A travelling merchant',
    fits: (s) => s.gold >= 2 * TOWN.merchant.gold[0],
    draw: (s, c, dice) => {
      const M = TOWN.merchant;
      const goods = [...WARES_HE_HAS].sort((a, b) => dice(1 + WARES_HE_HAS.indexOf(a)) - dice(1 + WARES_HE_HAS.indexOf(b)));
      const spend = Math.max(M.gold[0], Math.min(M.gold[1], s.gold / 2));
      for (const g of goods) {
        const each = PRICES.goods[g][0] * M.price;
        const n = Math.min(Math.floor(spend / each), Math.floor(capacity(s, g) - s[g]));
        if (n < 1) continue;
        (c.good = g), (c.n = n), (c.gold = Math.ceil(n * each));
        return true;
      }
      return false;
    },
    says: (_, c) => `A stranger with one loaded mule is leaving the valley. He will let his last goods go for little: ${c.n} ${GOOD_WORD[c.good!]}.`,
    choices: (s, c) => [
      { label: 'Buy the lot', does: `${c.n} ${GOOD_WORD[c.good!]}, well under the usual price.`, gold: c.gold, problem: s[c.good!] + c.n > capacity(s, c.good!) ? 'No room in the stores.' : null, act: () => (addToStores(s, c.good!, c.n), `You bought ${c.n} ${GOOD_WORD[c.good!]}.`) },
      { label: 'Let him go', does: 'Nothing changes.', act: () => 'The merchant went on his way.' },
    ],
  },
  sickness: {
    title: 'Sickness in the town',
    fits: (s) => villagerCount(s) >= TOWN.sickness.folk && !s.town.sick.length,
    draw: (s, c, dice) => {
      const all = folk(s);
      c.n = Math.max(1, Math.round(all.length * TOWN.sickness.share));
      const ill = all.map((u) => ({ u, d: dice(u.id + 50) })).sort((a, b) => a.d - b.d || a.u.id - b.u.id).slice(0, c.n);
      s.town.sick = ill.map(({ u }) => ({ id: u.id, until: s.tick + 2 * DAY_TICKS, dies: false }));
    },
    says: (s, c) => `${cap(some(c.n, 'villager'))} ${c.n === 1 ? 'has' : 'have'} a fever and cannot work.${frail(s) ? ` In a town this ${frail(s)}, one of them may not live.` : ''}`,
    choices: (s, c) => {
      const S = TOWN.sickness;
      const weak = frail(s);
      return [
        { label: 'Send for a healer', does: 'Back at work in half a day. Nobody dies.', gold: c.n * S.gold, act: () => (sickUntil(s, S.healed), 'The healer came. The sick will soon be well.') },
        { label: 'Everyone stays at home', does: 'Nobody works for a day, and then all are well. Nobody dies.', act: () => (sickUntil(s, S.home), stayHome(s, S.home), 'The town stays indoors until the fever has passed.') },
        { label: 'Let it run its course', does: `The sick stay in bed for ${some(S.left, 'day')}.${weak ? ` The town is ${weak}: one will die.` : ' Nobody dies: the town is fed and content enough.'}`, act: () => (sickUntil(s, S.left, weak !== null), 'The sick keep to their beds.') },
      ];
    },
  },
  wedding: {
    title: 'A wedding',
    fits: (s) => villagerCount(s) >= TOWN.wedding.folk && s.mood.score >= MOOD.low,
    says: () => 'Two of your villagers are to marry, and they ask for your blessing.',
    choices: (s) => {
      const W = TOWN.wedding;
      return [
        { label: 'Give them a feast', does: mood(W.joy), food: W.food, act: () => (lift(s, W.joy, 'A wedding feast'), 'The town danced at the wedding.') },
        { label: 'Give them a purse', does: mood(W.gift), gold: W.gold, act: () => (lift(s, W.gift, 'A wedding gift'), 'The couple thank you for your gift.') },
        { label: 'Wish them well', does: mood(W.wish, 1), act: () => (lift(s, W.wish, 'A wedding', 1), 'The two were married.') },
      ];
    },
  },
  thief: {
    title: 'A thief in the storehouse',
    fits: (s) => lootOf(s).length > 0,
    draw: (s, c, dice) => {
      const all = lootOf(s);
      c.good = all[Math.floor(dice(1) * all.length)]!;
      c.n = Math.min(TOWN.thief.most, Math.floor(s[c.good] * TOWN.thief.share));
      s[c.good] -= c.n;
    },
    says: (_, c) => `${c.n} ${GOOD_WORD[c.good!]} went missing in the night. Someone here knows where.`,
    choices: (s, c) => {
      const T = TOWN.thief;
      const half = Math.ceil(c.n / 2);
      const back = (n: number): number => (c.good === 'gold' ? ((s.gold += n), n) : addToStores(s, c.good!, n));
      return [
        { label: 'Offer a reward', does: `Half of it comes back: ${half} ${GOOD_WORD[c.good!]}.`, gold: T.reward, act: () => `The reward worked: ${back(half)} ${GOOD_WORD[c.good!]} came back.` },
        { label: 'Search every house', does: `All of it comes back. Everyone is kept in for a few hours, and ${mood(T.cross)}.`, risky: true, act: () => (stayHome(s, T.search), lift(s, T.cross, 'Houses were searched'), `The search found ${back(c.n)} ${GOOD_WORD[c.good!]}.`) },
        { label: 'Let it go', does: 'What was taken is gone.', act: () => 'The thief was never found.' },
      ];
    },
  },
  deserter: {
    title: 'A deserter',
    fits: (s) => nextLord(s) !== '' && s.town.told !== s.nextRaid,
    draw: (s, c) => void (c.lord = nextLord(s)),
    says: (_, c) => `A man has run from the camp of ${LORDS[c.lord as LordId].name}. He knows when the next raid comes, and how strong it is.`,
    choices: (s, c) => {
      const D = TOWN.deserter;
      const tell = (): string => ((s.town.told = s.nextRaid), `The deserter talks: ${plan(s)}. When the horn goes you will know from which side.`);
      return [
        { label: 'Pay him to talk', does: `The day, hour and size of ${LORDS[c.lord as LordId].name}'s raid, and its side when the horn goes.`, gold: D.gold, act: tell },
        { label: 'Let him live here', does: `He tells the same and stays as a villager. People don't trust him: ${mood(D.wary)}.`, act: () => (settleIn(s, 1), lift(s, D.wary, 'A raider lives in the town'), tell()) },
        { label: 'Send him off', does: 'Nothing changes.', act: () => 'The deserter was sent off.' },
      ];
    },
  },
  tribute: {
    title: 'A demand for tribute',
    fits: (s) => nextLord(s) !== '' && s.town.angry !== s.nextRaid,
    draw: (s, c) => {
      c.lord = nextLord(s);
      c.gold = nextPlan(s).size * TOWN.tribute.each;
    },
    says: (_, c) => `A rider brings word from ${LORDS[c.lord as LordId].name}: pay ${c.gold} gold, or the next raid comes to take it.`,
    choices: (s, c) => {
      const T = TOWN.tribute;
      return [
        { label: 'Pay', does: `${lordName(c.lord)} leaves out the next raid. The one after comes as planned.`, gold: c.gold, act: () => (s.nextRaid++, (s.coming = null), `${lordName(c.lord)} took the gold. That raid will not come.`) },
        { label: 'Send back an insult', does: `${mood(T.proud)}, but the next raid is a quarter bigger.`, risky: true, act: () => ((s.town.angry = s.nextRaid), lift(s, T.proud, 'You stood up to a warlord'), `The town cheers. ${lordName(c.lord)} will not forget it.`) },
        { label: 'Refuse', does: 'The next raid comes as it would have.', act: () => 'The rider left with nothing.' },
      ];
    },
  },
  frost: {
    title: 'A hard frost is coming',
    fits: (s) => (seasonOf(s.tick) === 'winter' || yearDay(s) === 3 * DAYS_PER_SEASON - 1) && villagerCount(s) >= 4,
    draw: (s, c) => void (c.n = villagerCount(s) * FIREWOOD_PER_DAY),
    says: () => `The old people feel a bitter cold on the way, ${some(TOWN.frost.days, 'night')} of it.`,
    choices: (s, c) => [
      { label: 'Stack the wood indoors now', does: 'The homes stay warm and burn no more than this.', wood: c.n, act: () => 'The wood is stacked and dry. Let the frost come.' },
      { label: 'Everyone keeps by the fire', does: 'Nobody works for a day, and no more wood is burnt.', act: () => (stayHome(s, 1), 'The town keeps by its fires until the frost has passed.') },
      { label: 'Carry on', does: `About ${c.n} more wood burnt on each of the next ${some(TOWN.frost.days, 'morning')}. If it runs out, ${mood(TOWN.frost.short)}.`, act: () => ((s.town.frost = TOWN.frost.days), 'The frost is here. The fires burn high.') },
    ],
  },
  child: {
    title: 'A child is lost',
    fits: (s) => s.territory && villagerCount(s) >= TOWN.child.folk && !s.town.child && hourOf(s.tick) < 14,
    draw: (s, c, dice) => (c.t = lostAt(s, dice)) >= 0,
    says: (s, c) => `A child went for berries this morning and has not come back. The woods to the ${sideOf(s, c.t)} were the last anyone saw.`,
    choices: (s, c) => {
      const C = TOWN.child;
      return [
        { label: 'Go and look yourself', does: `The general searches the ringed woods on foot. Found within a day: ${mood(C.joy)}.`, general: true, problem: s.general.captive ? 'The general is a prisoner.' : null, act: () => ((s.town.child = { t: c.t, until: s.tick + DAY_TICKS }), `Take the general to the ringed woods in the ${sideOf(s, c.t)}, and look for the child.`) },
        { label: 'Pay the woodsmen to search', does: mood(C.relief), gold: C.gold, act: () => (lift(s, C.relief, 'A lost child was found'), 'The woodsmen brought the child home.') },
        { label: 'Wait', does: `The child finds the way home by itself, cold and scared: ${mood(C.worry, 1)}.`, act: () => (lift(s, C.worry, 'A child was lost for a night', 1), 'The child found the way home, cold and scared.') },
      ];
    },
  },
};
const EVENT_IDS = Object.keys(EVENTS) as TownEventId[];

/** Goods there's enough of for a thief to help himself. */
const lootOf = (s: SimState): Resource[] => (['gold', 'wood', 'weapons', ...FOOD_KINDS] as const).filter((g) => s[g] >= TOWN.thief.least);

/** The card's answers as they stand now; the last is the default. */
export function choicesOf(s: SimState, c: TownCard): Choice[] {
  return EVENTS[c.id].choices(s, c).map((o) => ({
    ...o,
    problem: o.problem ?? ((o.gold ?? 0) > s.gold ? 'Not enough gold.' : (o.food ?? 0) > foodOf(s) ? 'Not enough food.' : (o.wood ?? 0) > s.wood ? 'Not enough wood.' : null),
  }));
}

/** The 'town' command: answers card `no`. A choice that can't be paid for is refused and the card stays. */
export function chooseTown(s: SimState, no: number, choice: number): void {
  const c = s.town.card;
  if (!c || c.no !== no) return;
  const o = choicesOf(s, c)[choice];
  if (!o) return;
  if (o.problem) return emit(s, 'denied', o.problem);
  s.gold -= o.gold ?? 0;
  s.wood -= o.wood ?? 0;
  if (o.food) eat(s, o.food);
  s.town.card = null;
  const key = `${c.id} ${choice}`;
  s.stats.town[key] = (s.stats.town[key] ?? 0) + 1;
  emit(s, 'town', o.act());
}

/** Nothing going on that a card would get in the way of: no raid, and none within the day it waits. */
const quiet = (s: SimState): boolean => !s.coming && s.raids.every((r) => r.done) && ticksToNextRaid(s) > Math.max(RAID_WARNING, TOWN.waits);

/** Puts an event's card up. False if it doesn't fit the town now (tests and the dev hook call it too). */
export function drawEvent(s: SimState, id: TownEventId): boolean {
  const e = EVENTS[id];
  if (s.town.card || !e.fits(s)) return false;
  const no = s.town.count + 1;
  const c: TownCard = { id, no, until: s.tick + TOWN.waits, n: 0, gold: 0, good: null, lord: '', t: -1 };
  if (e.draw?.(s, c, (k) => hash2(s.seed + no * 977, k + 3001)) === false) return false;
  s.town.count = no;
  s.town.card = c;
  s.town.last = [...s.town.last, id].slice(-TOWN.apart);
  s.town.next = s.tick + Math.round(TOWN.gap[0] + TOWN.gap[1] * hash2(s.seed + no * 977, 3000));
  return true;
}

function lookForOne(s: SimState): void {
  const h = hourOf(s.tick);
  if (h < TOWN.hours[0] || h > TOWN.hours[1] || !quiet(s)) return;
  const dice = (id: TownEventId): number => hash2(s.seed + (s.town.count + 1) * 613, EVENT_IDS.indexOf(id) + 2003);
  const fit = EVENT_IDS.filter((id) => !s.town.last.includes(id) && EVENTS[id].fits(s));
  // Those that belong to a season go first while it lasts: they fit for only a few days a year.
  const rank = (id: TownEventId): number => dice(id) + (id === 'festival' || id === 'frost' ? 0.4 : 0);
  for (const id of fit.sort((a, b) => rank(b) - rank(a))) if (drawEvent(s, id)) return;
}

/** Once a tick: the next event, the card's day, the sick, the frost and the child. */
export function stepTown(s: SimState): void {
  const t = s.town;
  if (t.on && !t.card && s.tick >= t.next && s.tick % TOWN.look === 0) lookForOne(s);
  const c = t.card;
  if (c) {
    // The warlord it's about is beaten: there's nothing left to answer.
    if (c.lord && s.warlords.some((w) => w.id === c.lord && w.beaten)) t.card = null;
    else if (s.tick >= c.until || s.raids.some((r) => !r.done)) chooseTown(s, c.no, choicesOf(s, c).length - 1);
  }
  if (t.lifts.length && t.lifts.some((l) => l.until <= s.tick)) t.lifts = t.lifts.filter((l) => l.until > s.tick);
  if (t.sick.length && t.card?.id !== 'sickness') stepSick(s);
  if (t.frost > 0 && isDawn(s.tick)) stepFrost(s);
  if (t.child) stepChild(s);
}

function stepSick(s: SimState): void {
  const over = s.town.sick.filter((q) => q.until <= s.tick);
  if (!over.length) return;
  s.town.sick = s.town.sick.filter((q) => q.until > s.tick);
  for (const q of over) {
    const u = q.dies ? s.units.find((o) => o.id === q.id && o.hp > 0) : undefined;
    if (!u) continue;
    u.hp = 0; // sim.ts lays him among the dead
    emit(s, 'villagerKilled', 'A villager has died of the fever.');
  }
  if (!s.town.sick.length) emit(s, 'town', 'The fever has passed.');
}

function stepFrost(s: SimState): void {
  s.town.frost--;
  const want = villagerCount(s) * FIREWOOD_PER_DAY;
  const burnt = Math.min(s.wood, want);
  s.wood -= burnt;
  if (burnt < want) lift(s, TOWN.frost.short, 'People froze in the frost');
  emit(s, 'town', burnt < want ? 'The wood ran out in the frost, and people froze.' : `The frost cost ${burnt} more wood last night.`);
}

function stepChild(s: SimState): void {
  const c = s.town.child!;
  const C = TOWN.child;
  const g = generalUnit(s);
  if (g && Math.hypot(tileCentre(c.t % GRID) - g.x, tileCentre(Math.floor(c.t / GRID)) - g.z) < C.near) {
    s.town.child = null;
    lift(s, C.joy, 'The general found a lost child');
    emit(s, 'town', 'You found the child! The whole town is glad.');
  } else if (s.tick >= c.until || s.raids.some((r) => !r.done)) {
    s.town.child = null;
    lift(s, C.worry, 'A child was lost for a night', 1);
    emit(s, 'town', 'The child found the way home alone, cold and scared.');
  }
}
