// 8, 8a: the raid panel's line: what's coming, who's here, and where a siege stands. Pure, for the HUD and its tests.

import { LORDS, SIEGE, siegeForce, TICK_HZ, type SiegeEngine } from '../sim/config.ts';
import { comingFrom, comingLord, NO_RAIDS, ticksToNextRaid } from '../sim/raids.ts';
import type { SimState, Unit } from '../sim/types.ts';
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
  const siege = live.find((r) => r.siege > 0);
  const LOOK = 'Click to look at the raiders';
  if (siege && !siege.leaving) {
    const name = siege.great ? 'THE GREAT SIEGE' : 'SIEGE';
    if (!siege.seen) return { text: `${name}! Not seen yet`, more: 'A siege army is out there. Someone has to see it before you know more.', on: true };
    const engines = s.units.filter((u) => u.kind === 'ram' && u.raid === siege.id && u.hp > 0);
    const men = count(siege.alive - engines.length, 'man', 'men');
    if (siege.phase === 'march') return { text: `${name}: ${men} on the way`, more: `They will make camp out of your engines' reach. ${LOOK}`, on: true };
    if (siege.phase === 'gather') {
      const raw = engines.filter((u) => u.timer > 0);
      const doing = raw.length ? `building ${list(raw)}` : engines.length ? `${list(engines)} ready` : 'camped';
      return { text: `${name}: ${men}, ${doing} · assault in ${clock(siege.until - s.tick)}`, more: `Their camp is out of your engines' reach: ride out and break what they build, or make ready. ${engines.length ? 'By night they sleep under a few guards: the general could creep in and burn one engine with his torch. ' : ''}${LOOK}`, on: true };
    }
    const left = list(engines);
    return { text: `${name}, THE ASSAULT: ${men}${left ? `, ${left}` : ''} left`, more: `They give up in ${clock(siege.since + SIEGE.lasts - s.tick)}. ${LOOK}`, on: true };
  }
  if (live.length) {
    // 8: a band nobody has seen yet isn't counted.
    const left = live.reduce((a, r) => a + (r.seen ? r.alive : 0), 0);
    // 8c: whose band it is, once it's been seen.
    const lord = live.find((r) => r.seen && r.lord)?.lord;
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
  const own = s.warlords.find((w) => w.region === r);
  if (own && standing(s, r)) return `${LORDS[own.id].name}'s stronghold, ${count(men, 'man', 'men')}. Send an army: take it, ${LORDS[own.id].their} raids end and ${LORDS[own.id].their} men stay away from the Great Siege${general}`;
  const lord = campLord(s, r);
  return (lord ? `a camp of ${LORDS[lord.id].name}'s, ${count(men, 'man', 'men')}: clear it first. With all ${LORDS[lord.id].their} camps gone, ${LORDS[lord.id].their} raids are smaller` : 'bandit camp: clear it first') + general;
}

/** The end screen's words once the Great Siege is survived. */
export function wonText(s: SimState, days: number): string {
  const n = s.stats.raidsSurvived;
  return `You held out for ${count(days, 'day')} and beat off ${count(n, 'raid')}. Raiders slain: ${s.stats.raidersKilled}. The winters go on if you want them to, each siege bigger than the last.`;
}
