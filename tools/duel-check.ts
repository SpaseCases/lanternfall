// 9: how many raiders the general is worth. He stands on open ground, on foot, and N axemen come at him from the half circle in front.
// A scripted player fights: turns to the nearest, blocks a blow he has had `REACT` ticks to see (and misses some), strikes when
// one is in reach, steps back when they get round him. Prints his wins per N and the most he beats at least half the time.
// 34: --lords: each warlord alone against him, by three hands: one who blocks and steps aside, one who only blocks, one who only strikes.
// node tools/duel-check.ts [--lords [--lord=widow] [--guards=2]] [--trials=16] [--from=2] [--most=8] [--weapon=sword|mace|axe]
import { CHIEF, DUEL, GRID, LORD_IDS, RAIDER_MELEE, RAIDERS, TICK_HZ, type LordId, type WeaponName } from '../src/sim/config.ts';
import { GEN_IDLE, generalUnit } from '../src/sim/general.ts';
import { rideOut } from '../src/sim/chiefs.ts';
import { clearDeposits } from '../src/sim/nodes.ts';
import { step } from '../src/sim/sim.ts';
import { addRaider, createState } from '../src/sim/state.ts';
import type { GeneralInput, SimState, Unit } from '../src/sim/types.ts';

/** Ticks before he answers a wind-up (0.23 s), the share of blows he misreads, and how long he fights at most (s). */
const REACT = 7;
const MISREAD = 0.2;
/** Cosine of half what he sees across. */
const VIEW = 0.64;
const LIMIT = 40;
/** How fast he turns (radians a tick: a quick flick of the mouse). */
const TURN = 0.21;
/** They come from this wide an arc in front of him (radians). */
const ARC = 3.4;

export interface Duel { won: boolean; hp: number; secs: number; killed: number }

/** One fight against `n` axemen. */
export function duel(seed: number, n: number, weapon: WeaponName = 'sword'): Duel {
  const s = createState(seed, { territory: false });
  clearDeposits(s, 0, 0, GRID - 1, GRID - 1);
  s.nextRaid = 1e6;
  step(s, [{ t: 'general', on: true }, ...(weapon === 'sword' || weapon === 'bow' ? [] : [{ t: 'giveGear' as const, items: [weapon] }])]);
  const g = generalUnit(s)!;
  [g.x, g.z] = [60, 60];
  // The script's own dice (not the sim's).
  let dice = seed * 7919 + n * 104729;
  const roll = (): number => ((dice = (Math.imul(dice, 1103515245) + 12345) >>> 0) / 2 ** 32);
  const men = Array.from({ length: n }, (_, i) => {
    const a = ((i + 0.2 + roll() * 0.6) / n - 0.5) * ARC;
    const d = 4.5 + roll() * 1.8;
    return addRaider(s, 60 + Math.sin(a) * d, 60 + Math.cos(a) * d, RAIDERS.axe.hp, -1);
  });
  const misread = new Map<Unit, boolean>();
  for (let t = 0; t < LIMIT * TICK_HZ; t++) {
    const u = generalUnit(s);
    const live = men.filter((m) => m.hp > 0);
    if (!u || !live.length) return { won: !!u, hp: u?.hp ?? 0, secs: t / TICK_HZ, killed: n - live.length };
    // Out of their sight (RAIDER_MELEE.aggro) they'd walk on to the keep: here they keep coming.
    for (const m of live) {
      const d = Math.hypot(m.x - u.x, m.z - u.z);
      if (d > 6.5) [m.x, m.z] = [u.x + ((m.x - u.x) / d) * 6.5, u.z + ((m.z - u.z) / d) * 6.5];
    }
    step(s, [{ t: 'gen', input: play(s, u, live, misread, roll, weapon) }]);
  }
  return { won: false, hp: -1, secs: LIMIT, killed: men.filter((m) => m.hp <= 0).length };
}

function play(s: SimState, u: Unit, live: Unit[], misread: Map<Unit, boolean>, roll: () => number, weapon: WeaponName): GeneralInput {
  const by = live.map((m) => ({ m, dx: m.x - u.x, dz: m.z - u.z, d: Math.hypot(m.x - u.x, m.z - u.z) })).sort((a, b) => a.d - b.d);
  let mark = by[0]!;
  let block = false;
  const g = s.general;
  for (const o of by) {
    if (o.m.timer <= 0) misread.delete(o.m);
    else if (!misread.has(o.m)) misread.set(o.m, roll() < MISREAD);
    // A blow on its way that he has seen (on his screen: about 100 degrees across): turn to it, shield up.
    const shown = o.dx * g.fx + o.dz * g.fz > VIEW * o.d;
    if (shown && o.m.timer > 0 && o.m.timer <= RAIDER_MELEE.windup - REACT && o.d < 2 && !misread.get(o.m) && !block) (mark = o), (block = true);
  }
  // Three or more right on him: give ground, away from their middle (he is twice as fast, so backing off sooner would only be running).
  const close = by.filter((o) => o.d < 1.5);
  let [mx, mz] = [0, 0];
  if (close.length >= 3) {
    for (const o of close) (mx -= o.dx / o.d), (mz -= o.dz / o.d);
    const l = Math.hypot(mx, mz) || 1;
    (mx /= l), (mz /= l);
  }
  // He turns toward it no faster than a hand does.
  const have = Math.atan2(g.fx, g.fz);
  const off = Math.atan2(mark.dx, mark.dz) - have;
  const to = have + Math.max(-TURN, Math.min(TURN, Math.atan2(Math.sin(off), Math.cos(off))));
  const swing = !block && by[0]!.d < 2 && s.general.stamina >= 12;
  return { ...GEN_IDLE, mx, mz, fx: Math.sin(to), fz: Math.cos(to), block: block || (!swing && by[0]!.d < 2), click: swing, weapon };
}

/** 34: how he fights a warlord. */
export type Hand = 'sound' | 'blocks' | 'strikes';
/** One fight against a warlord on foot (`guards`: with his two axemen). He leaves the general alone past 40 s of it: a draw. */
export function lordDuel(seed: number, id: LordId, hand: Hand, weapon: WeaponName = 'sword', guards = 0): Duel {
  const s = createState(seed, { territory: false });
  clearDeposits(s, 0, 0, GRID - 1, GRID - 1);
  s.nextRaid = 1e6;
  step(s, [{ t: 'general', on: true }, ...(weapon === 'sword' || weapon === 'bow' ? [] : [{ t: 'giveGear' as const, items: [weapon] }])]);
  const g = generalUnit(s)!;
  [g.x, g.z] = [60, 60];
  let dice = seed * 7919 + LORD_IDS.indexOf(id) * 104729 + 11;
  const roll = (): number => ((dice = (Math.imul(dice, 1103515245) + 12345) >>> 0) / 2 ** 32);
  const u = addRaider(s, 60, 65.5, CHIEF.hp, -1);
  if (!s.warlords.some((o) => o.id === id)) s.warlords.push({ id, region: 0, beaten: false, at: 'home', unit: -1, guards: [], led: 0, struck: -1, since: 0, dungeon: false, signs: 0, until: 0, angry: false, blow: '', blows: 0, ax: 0, az: 0, open: -1 });
  rideOut(s, id, u);
  u.role = 'axe';
  const w = s.warlords.find((o) => o.id === id)!;
  const men = Array.from({ length: guards }, (_, i) => addRaider(s, 58 + i * 4, 66, RAIDERS.axe.hp, -1));
  const misread = new Map<Unit, boolean>();
  let side = 1, wrong = false, was = 0;
  for (let t = 0; t < LIMIT * TICK_HZ; t++) {
    const me = generalUnit(s);
    if (!me || u.hp <= 0) return { won: !!me, hp: me?.hp ?? 0, secs: t / TICK_HZ, killed: u.hp <= 0 ? 1 : 0 };
    const heavy = u.timer > 0 && w.blow === 'heavy';
    if (u.timer > was) (side = roll() < 0.5 ? 1 : -1), (wrong = roll() < MISREAD);
    was = u.timer;
    let input = play(s, me, [u, ...men].filter((m) => m.hp > 0), misread, roll, weapon);
    if (hand === 'strikes') input = { ...input, block: false, click: s.general.stamina >= 12 };
    const dx = u.x - me.x, dz = u.z - me.z, d = Math.hypot(dx, dz) || 1;
    // He sees the big one coming, and goes once it's committed (and he has had his moment to see that).
    if (hand === 'sound' && heavy && !wrong) {
      input = { ...input, block: false, click: false };
      if (u.timer <= DUEL.lock - 2) input = { ...input, mx: (dz / d) * side, mz: (-dx / d) * side, sprint: true };
    } else if (d > 1.6 && u.timer <= 0) input = { ...input, mx: dx / d, mz: dz / d };
    step(s, [{ t: 'gen', input }]);
  }
  return { won: false, hp: -1, secs: LIMIT, killed: 0 };
}

if (process.argv.includes('--lords')) {
  const n = Number(process.argv.find((a) => a.startsWith('--trials='))?.slice(9) ?? 16);
  const weapon = (process.argv.find((a) => a.startsWith('--weapon='))?.slice(9) ?? 'sword') as WeaponName;
  const guards = Number(process.argv.find((a) => a.startsWith('--guards='))?.slice(9) ?? 0);
  const one = process.argv.find((a) => a.startsWith('--lord='))?.slice(7);
  for (const id of LORD_IDS.filter((o) => !one || o === one)) console.log(`${id.padEnd(7)}`, (['sound', 'blocks', 'strikes'] as Hand[]).map((hand) => {
    const all = Array.from({ length: n }, (_, i) => lordDuel(i + 1, id, hand, weapon, guards)), won = all.filter((d) => d.won);
    return `${hand}: ${won.length}/${n} won, ${won.length ? Math.round(won.reduce((a, d) => a + d.hp, 0) / won.length) : '-'} hp left, ${(all.reduce((a, d) => a + d.secs, 0) / n).toFixed(0)} s`;
  }).join(' | '));
} else if (process.argv[1]?.endsWith('duel-check.ts')) {
  const opt = (k: string, d: string): string => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
  const trials = Number(opt('trials', '16'));
  const weapon = opt('weapon', 'sword') as WeaponName;
  let worth = 0;
  for (let n = Number(opt('from', '2')); n <= Number(opt('most', '8')); n++) {
    const all = Array.from({ length: trials }, (_, i) => duel(i + 1, n, weapon));
    const won = all.filter((d) => d.won);
    const avg = (f: (d: Duel) => number, of: Duel[]): string => (of.length ? (of.reduce((a, d) => a + f(d), 0) / of.length).toFixed(1) : '-');
    if (won.length * 2 >= trials) worth = n;
    const late = all.filter((d) => d.hp < 0).length;
    if (late) worth = -99;
    console.log(`${late ? `${late} UNFINISHED · ` : ''}${n} axemen: won ${won.length}/${trials}, hp left ${avg((d) => d.hp, won)}, killed ${avg((d) => d.killed, all)}, ${avg((d) => d.secs, all)} s`);
  }
  console.log(`On foot with the ${weapon} he is worth ${worth}${weapon === 'sword' ? ` (asked: 4 or 5): ${worth >= 4 && worth <= 5 ? 'PASS' : 'FAIL'}` : ' (the sword: 4 or 5)'}`);
}
