// 8, 8a: the raid panel's line: what's coming, who's here, and where a siege stands. Pure, for the HUD and its tests.

import { DAY_TICKS, EDGES, LORDS, PARLEY, SIEGE, siegeForce, TICK_HZ, type SiegeEngine } from '../sim/config.ts';
import { comingFrom, comingLord, NO_RAIDS, ticksToNextRaid } from '../sim/raids.ts';
import { freedRisk, hasDungeon, prisonerProblem } from '../sim/chiefs.ts';
import { buyBackProblem, freedomPrice, heldAt, listed } from '../sim/plunder.ts';
import type { Raid, SimState, Unit, Warlord } from '../sim/types.ts';
import { valleyFor } from '../sim/valley.ts';
import { villagerName } from '../data/villagers.ts';
import { campLord, nextPlan, standing } from '../sim/warlords.ts';

const clock = (ticks: number): string => {
  const secs = Math.max(0, Math.ceil(ticks / TICK_HZ));
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
};
const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const NAME: Record<SiegeEngine, [string, string]> = { ram: ['ram', 'rams'], tower: ['siege tower', 'siege towers'], catapult: ['catapult', 'catapults'], trebuchet: ['trebuchet', 'trebuchets'] };
const list = (units: readonly Unit[]): string =>
  (Object.keys(NAME) as SiegeEngine[]).flatMap((k) => { const n = units.filter((u) => (u.engine || 'ram') === k).length; return n ? [count(n, ...NAME[k])] : []; }).join(', ');

/** The line, a longer one for its tooltip, and whether it's an alarm. */
export interface RaidLine { text: string; more: string; on: boolean }

export function raidLine(s: SimState): RaidLine {
  const live = s.raids.filter((r) => !r.done);
  const LOOK = 'Click to look at the raiders';
  // 32: a siege may have two camps: those that have been seen are added up.
  const camps = live.filter((r) => r.siege > 0 && !r.leaving);
  if (camps.length) {
    const name = camps[0]!.great ? 'THE GREAT SIEGE' : 'SIEGE';
    const seen = camps.filter((r) => r.seen);
    if (!seen.length) return { text: `${name}! Not seen yet`, more: 'A siege army is out there. Someone has to see it before you know more.', on: true };
    const at = (phase: Raid['phase']): boolean => camps.some((r) => r.phase === phase);
    const engines = s.units.filter((u) => u.kind === 'ram' && u.hp > 0 && seen.some((r) => r.id === u.raid));
    const men = count(seen.reduce((a, r) => a + r.alive, 0) - engines.length, 'man', 'men') + (seen.length > 1 ? ' on two sides' : '');
    const sides = seen.length > 1 ? `They come from the ${seen.map((r) => EDGES[r.edge]!).join(' and the ')}. ` : seen.length < camps.length && !at('march') ? 'There is a second camp that nobody has seen. ' : '';
    if (!at('assault') && !at('gather')) return { text: `${name}: ${men} on the way`, more: `${sides}They will make camp out of your engines' reach. ${LOOK}`, on: true };
    if (!at('assault')) {
      const raw = engines.filter((u) => u.timer > 0);
      const doing = raw.length ? `building ${list(raw)}` : engines.length ? `${list(engines)} ready` : 'camped';
      return { text: `${name}: ${men}, ${doing} · assault in ${clock(camps[0]!.until - s.tick)}`, more: `${sides}Their camp is out of your engines' reach: ride out and break what they build, or make ready. ${engines.length ? 'By night they sleep under a few guards: the general could creep in and burn one engine with his torch. ' : ''}${LOOK}`, on: true };
    }
    const left = list(engines);
    const since = Math.max(...camps.filter((r) => r.phase === 'assault').map((r) => r.since));
    return { text: `${name}, THE ASSAULT: ${men}${left ? `, ${left}` : ''} left`, more: `${sides}They give up in ${clock(since + SIEGE.lasts - s.tick)}. ${LOOK}`, on: true };
  }
  if (live.length) {
    // 8: a band nobody has seen yet isn't counted.
    const left = live.reduce((a, r) => a + (r.seen ? r.alive : 0), 0);
    // 8c: whose band it is, once it's been seen.
    const lord = live.find((r) => r.seen && r.lord)?.lord;
    // 28: on its way, with far to go: the clock runs on to the hour it was due.
    if (!live.some((r) => r.near)) return { text: `${lord ? cap(LORDS[lord].name) : 'Raiders'} on the way${left ? `, ${count(left, 'raider')}` : ''}: here in ${clock(Math.max(...live.map((r) => r.due)) - s.tick)}`, more: `They have set out and are still far off. ${LOOK}`, on: false };
    return { text: left ? `RAID! ${count(left, 'raider')} left` : 'RAID! Not seen yet', more: lord ? `${cap(LORDS[lord].name)}'s band. ${LOOK}` : LOOK, on: true };
  }
  if (s.nextRaid >= NO_RAIDS) return { text: 'Raids off', more: LOOK, on: false };
  // 8: nothing is known until the horn goes, a day ahead.
  // 9t: or a deserter has told.
  if (!s.coming && s.town.told !== s.nextRaid) return { text: 'No raid in sight', more: LOOK, on: false };
  const p = nextPlan(s);
  const from = comingFrom(s);
  // 8c: the scouts say whose band it is, what it brings and how to be ready.
  const lord = p.siege ? null : s.coming ? comingLord(s) : p.lord || null;
  const what = lord ? cap(LORDS[lord].name) : !p.siege ? 'Raid' : siegeForce(p.year, s.level).great ? 'The Great Siege' : 'Siege';
  return { text: `${what} in ${clock(ticksToNextRaid(s))}${from ? `, from the ${from}` : ''}`, more: p.siege ? 'A siege army makes camp, builds its engines and attacks the next morning.' : lord ? `${cap(LORDS[lord].name)} brings ${LORDS[lord].brings}. ${LORDS[lord].against}` : LOOK, on: false };
}

const cap = (t: string): string => t[0]!.toUpperCase() + t.slice(1);

/** 8c: a region that a camp still holds, for its hover: whose it is and what clearing it does. */
export function campWords(s: SimState, r: number): string {
  const men = s.units.filter((u) => u.camp === r && u.hp > 0).length;
  // 9: the captured general is here.
  const general = s.general.captive?.region === r && !s.general.captive.way ? '. Your general is held here' : '';
  // 29: and what raiders brought there.
  const has = heldAt(s, r);
  const held = general + (has ? `. Held here: ${listed(has.goods, has.people)}` : '');
  const own = s.warlords.find((w) => w.region === r);
  if (own && standing(s, r)) return `${LORDS[own.id].name}'s stronghold, ${count(men, 'man', 'men')}. Send an army: take it, ${LORDS[own.id].their} raids end and ${LORDS[own.id].their} men stay away from the Great Siege. ${whereabouts(own)}${held}`;
  const lord = campLord(s, r);
  return (lord ? `a camp of ${LORDS[lord.id].name}'s, ${count(men, 'man', 'men')}: clear it first. With all ${LORDS[lord.id].their} camps gone, ${LORDS[lord.id].their} raids are smaller` : 'bandit camp: clear it first') + held;
}

/** 33: where a warlord is, on his stronghold's hover. */
const whereabouts = (w: Warlord): string => {
  const he = LORDS[w.id].their === 'her' ? 'She' : 'He';
  return w.at === 'held' ? `${he} is ${w.dungeon ? 'in your dungeon' : 'tied up in your town'}` : w.at === 'raid' ? `${he} is away with ${LORDS[w.id].their} band` : w.at === 'hurt' ? `${he} is laid up, wounded` : `${he} is there`;
};

/** 33, 34: a warlord you hold: for how long, how it stands, what each choice does, and why he can't go now. */
export function prisonerLines(s: SimState, w: Warlord): { since: string; text: string; why: string | null; ransom: string; free: string; keep: string; days: number } {
  const [he, him, their] = LORDS[w.id].their === 'her' ? ['she', 'her', 'her'] : ['he', 'him', 'his'];
  const days = Math.floor((s.tick - w.since) / DAY_TICKS);
  return {
    days,
    since: `${w.dungeon ? 'in your dungeon' : 'tied up in your town'} ${days < 1 ? 'since today' : `for ${count(days, 'day')}`}`,
    text: w.dungeon
      ? [`No raids of ${their} come while you hold ${him}.`, `There are scratches round a bar: ${he} is working on a way out.`, `The bars are loose. ${cap(he)} will be gone within a day.`][w.signs]!
      : `${hasDungeon(s) ? `${cap(he)} was taken before you had a dungeon` : 'You have no dungeon before the manor'}: decide within a day, or ${he} slips away.`,
    why: prisonerProblem(s, w.id),
    ransom: `The gold is yours, and ${their} raids go on as before.`,
    free: `${cap(he)} skips ${their} next ${PARLEY.raids} raids, but each time there is a chance of ${Math.round(freedRisk(w.id) * 100)}% that ${he} comes anyway. It doesn’t stop the Great Siege.`,
    keep: `No raids of ${their} come while ${he} is there. Hold ${him} too long and ${he} will find a way out.`,
  };
}

/** The end screen's words once the Great Siege is survived. */
export function wonText(s: SimState, days: number): string {
  const n = s.stats.raidsSurvived;
  return `You held out for ${count(days, 'day')} and beat off ${count(n, 'raid')}. Raiders slain: ${s.stats.raidersKilled}. The winters go on if you want them to, each siege bigger than the last.`;
}

/** 29: one camp's lines: its people, its goods, and the button that buys the first of them back. */
export function heldLines(s: SimState, r: number): { who: string; goods: string; pay: string; why: string | null } | null {
  const has = heldAt(s, r);
  if (!has?.people.length) return null;
  const p = freedomPrice(s);
  const goods = listed(has.goods);
  const n = has.people.length;
  return {
    who: `${listed({}, has.people)} ${n === 1 ? 'is' : 'are'} held at the camp in ${valleyFor(s.seed).regions[r]!.name}. Pay, or storm the camp to free ${n === 1 ? 'them' : 'them all'}.`,
    goods: goods && `Your ${goods} ${Object.keys(has.goods).length === 1 && !/s$/.test(goods) ? 'lies' : 'lie'} there too.`,
    pay: `Buy ${villagerName(has.people[0]!.u.id)} back: ${p.gold} gold, ${p.food} food`,
    why: buyBackProblem(s, r),
  };
}
