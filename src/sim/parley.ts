// 9s: parleys. About twice a year a warlord sends word: he demands tribute, threatens, or offers a truce,
// and the town pays, refuses or answers back. A card waits a day in `s.parley.card`, never beside a town
// event's card, never in a raid or once the horn has gone; unanswered, it takes its last choice, which is
// free. What comes follows from the seed and how many have been, not from `s.rng`.
//
// The numbers and choices are here; what each warlord says is in src/ui/lordWords.ts. raids.ts asks
// `truceHolds` before it sounds the horn; warlords.ts reads `s.parley.mark` for a band's size.

import { LORDS, PARLEY, TOWN, type LordId } from './config.ts';
import { hourOf } from './clock.ts';
import { meet, speak } from './lordWord.ts';
import { hash2 } from './rng.ts';
import { emit } from './state.ts';
import { lift, moodWords, openTo, payFor, quiet, type Choice, type Draft } from './townEvents.ts';
import type { ParleyCard, ParleyKind, SimState } from './types.ts';
import { nextPlan, type Plan } from './warlords.ts';

export const PARLEY_KINDS: readonly ParleyKind[] = ['demand', 'threat', 'truce'];

const cap = (w: string): string => w[0]!.toUpperCase() + w.slice(1);
const he = (l: LordId): string => (LORDS[l].their === 'her' ? 'she' : 'he');
const pct = (n: number): string => `${Math.round(n * 100)}%`;
/** Marks the coming raid as smaller or bigger than planned. */
const mark = (s: SimState, size: number): void => void (s.parley.mark = { raid: s.nextRaid, size });
const truceOf = (s: SimState, l: LordId) => s.parley.truces.find((t) => t.lord === l);

/** The warlord whose ordinary raid is next, if nothing has been settled about it yet. */
function nextLord(s: SimState): LordId | null {
  if (s.nextRaid >= 1e5 || s.parley.mark?.raid === s.nextRaid) return null;
  const p = nextPlan(s);
  return !p.siege && p.lord && !truceOf(s, p.lord) ? p.lord : null;
}
/** Who would offer a truce now: a warlord the town has met, still standing, with none yet. */
function truceLord(s: SimState): LordId | null {
  if (s.nextRaid >= 1e5) return null;
  const all = s.warlords.filter((w) => !w.beaten && w.at !== 'held' && s.parley.met.includes(w.id) && !truceOf(s, w.id));
  return all.length ? all[Math.floor(hash2(s.seed + (s.parley.count + 1) * 701, 4003) * all.length)]!.id : null;
}

/** What a truce haggled down to, or not, risks. */
export const truceRisk = (l: LordId, haggled: boolean): number => Math.min(0.9, PARLEY.breaks[l] + (haggled ? PARLEY.haggle.risk : 0));

const CHOICES: Record<ParleyKind, (s: SimState, c: ParleyCard) => Draft[]> = {
  demand: (s, c) => [
    { label: 'Pay', does: `${cap(LORDS[c.lord].their)} next raid does not come.`, gold: c.price, act: () => (s.nextRaid++, `${cap(LORDS[c.lord].name)} took the gold. That raid will not come.`) },
    { label: 'Answer back', risky: true, does: `${moodWords(TOWN.tribute.proud)}, but ${LORDS[c.lord].their} next raid is a quarter bigger.`, act: () => (mark(s, PARLEY.bigger), lift(s, TOWN.tribute.proud, 'You stood up to a warlord'), `The town cheers. ${cap(LORDS[c.lord].name)} will not forget it.`) },
    { label: 'Refuse', does: 'The raid comes as planned.', act: () => 'The rider left with nothing.' },
  ],
  threat: (s, c) => [
    { label: 'Give way', does: `${cap(LORDS[c.lord].their)} next band is a quarter smaller.`, [PARLEY.wants[c.lord]]: c.price, act: () => (mark(s, PARLEY.smaller), `${cap(LORDS[c.lord].name)} took it, and will leave some men at home.`) },
    {
      label: 'Call the bluff', risky: true,
      does: `${pct(PARLEY.bluffs[c.lord])} chance of a bluff: a quarter fewer men come, and ${moodWords(TOWN.tribute.proud)}. Otherwise a quarter more come.`,
      act: () => {
        if (hash2(s.seed + c.no * 811, 4005) >= PARLEY.bluffs[c.lord]) return mark(s, PARLEY.bigger), `It was no bluff. ${cap(LORDS[c.lord].name)} is gathering more men.`;
        mark(s, PARLEY.smaller);
        lift(s, TOWN.tribute.proud, 'You called a warlord’s bluff');
        return `It was a bluff! ${cap(LORDS[c.lord].name)} has fewer men than ${he(c.lord)} claimed.`;
      },
    },
    { label: 'Say nothing', does: 'The raid comes as planned.', act: () => 'The rider waited, and left without a word.' },
  ],
  truce: (s, c) => {
    const agree = (haggled: boolean): Draft => {
      const risk = truceRisk(c.lord, haggled);
      return {
        label: haggled ? 'Offer half' : 'Agree',
        does: `${cap(he(c.lord))} skips ${LORDS[c.lord].their} next ${PARLEY.raids} raids, but each time there is a ${pct(risk)} chance ${he(c.lord)} comes anyway. It doesn’t stop the Great Siege.`,
        [PARLEY.wants[c.lord]]: haggled ? Math.ceil(c.price * PARLEY.haggle.price) : c.price,
        act: () => (s.parley.truces.push({ lord: c.lord, raids: PARLEY.raids, risk }), `There is a truce with ${LORDS[c.lord].name}, for as long as it lasts.`),
      };
    };
    return [agree(false), agree(true), { label: 'Refuse', does: 'Nothing changes.', act: () => 'There is no truce.' }];
  },
};

/** The card's answers as they stand now; the last is the default. */
export const parleyChoices = (s: SimState, c: ParleyCard): Choice[] => openTo(s, CHOICES[c.kind](s, c));

/** The 'parley' command. A choice that can't be paid for is refused and the card stays. */
export function chooseParley(s: SimState, no: number, choice: number): void {
  const c = s.parley.card;
  const o = c?.no === no ? parleyChoices(s, c)[choice] : undefined;
  if (!c || !o) return;
  if (o.problem) return emit(s, 'denied', o.problem);
  payFor(s, o);
  s.parley.card = null;
  const key = `${c.kind} ${choice}`;
  s.stats.town[key] = (s.stats.town[key] ?? 0) + 1;
  emit(s, 'town', o.act());
}

/** Puts a warlord's card up. False if it doesn't fit now (tests and the dev hook call it too). */
export function drawParley(s: SimState, kind: ParleyKind): boolean {
  const p = s.parley;
  const lord = kind === 'truce' ? truceLord(s) : nextLord(s);
  if (p.card || s.town.card || !lord) return false;
  p.count++;
  const men = kind === 'truce' ? Math.max(PARLEY.least, nextPlan(s).siege ? 0 : nextPlan(s).size) : nextPlan(s).size;
  p.card = { kind, lord, no: p.count, until: s.tick + TOWN.waits, price: Math.round(men * PARLEY.each[kind]), first: meet(s, lord) };
  p.last = kind;
  p.next = s.tick + Math.round(PARLEY.gap[0] + PARLEY.gap[1] * hash2(s.seed + p.count * 701, 4001));
  return true;
}

/** Once a tick: the next parley, the card's day, and warlords whose stronghold has come into view. */
export function stepParley(s: SimState): void {
  if (!s.warlords.length) return;
  const p = s.parley;
  for (const w of s.warlords) if (!w.beaten && !p.met.includes(w.id) && s.regions[w.region]?.revealed) speak(s, w.id, 'met');
  if (p.truces.some((t) => s.warlords.some((w) => w.id === t.lord && w.beaten))) p.truces = p.truces.filter((t) => !s.warlords.some((w) => w.id === t.lord && w.beaten));
  const c = p.card;
  if (c) {
    if (s.warlords.some((w) => w.id === c.lord && w.beaten)) p.card = null;
    else if (s.tick >= c.until || s.raids.some((r) => !r.done)) chooseParley(s, c.no, parleyChoices(s, c).length - 1);
    return;
  }
  const h = hourOf(s.tick);
  if (s.nextRaid < 1 || s.tick < p.next || s.tick % TOWN.look !== 0 || h < TOWN.hours[0] || h > TOWN.hours[1] || !quiet(s)) return;
  const order = [...PARLEY_KINDS].sort((a, b) => Number(a === p.last) - Number(b === p.last) || hash2(s.seed + (p.count + 1) * 701, PARLEY_KINDS.indexOf(a) + 4010) - hash2(s.seed + (p.count + 1) * 701, PARLEY_KINDS.indexOf(b) + 4010));
  for (const k of order) if (drawParley(s, k)) return;
}

/** At the hour of the horn: does a truce keep this raid at home? If its lord breaks it, the horn goes as ever. */
export function truceHolds(s: SimState, plan: Plan): boolean {
  const t = !plan.siege && plan.lord ? truceOf(s, plan.lord) : undefined;
  if (!t) return false;
  const broken = hash2(s.seed + s.nextRaid * 389, 4007) < t.risk;
  if (broken || --t.raids <= 0) s.parley.truces = s.parley.truces.filter((o) => o !== t);
  if (broken) return (s.parley.broke = t.lord), false;
  s.nextRaid++;
  speak(s, t.lord, 'kept');
  emit(s, 'raidOff', `${cap(LORDS[t.lord].name)} keeps the truce: ${LORDS[t.lord].their} raid stays home.`);
  return true;
}
