// 31: the night before the assault. After dark a siege army sleeps by its fire while a few guards walk
// round the camp; the general can creep in and set one engine alight with his torch. A guard sees him in
// the light ahead of him, or from close by in the dark: he shouts, and a moment later the whole camp is up.
//
// Raid.camp holds the camp's night, Raid.alight the engines burning. raiderTactics.ts calls stepCamp once a
// tick while the army is camped, raids.ts calls stepAlight, sim.ts asks kipBrain and chase for the men's
// inputs, general.ts calls kindle. Nobody near: they sleep, get up and attack as if they had stood there.

import { clearLine, soldiersOut } from './army.ts';
import { hourOf, isNight } from './clock.ts';
import { CROWD, DT, ONE_HANDED, RAIDER, RAIDER_MELEE, SIEGE_NIGHT } from './config.ts';
import { landBlocked } from './field.ts';
import { handsFull, torchLit } from './gear.ts';
import { inGrid, tileIndex, tileOfMetres } from './grid.ts';
import { hasTorch, isLit } from './lights.ts';
import { emit } from './state.ts';
import type { GeneralInput, NightCamp, Raid, SimState, Unit, UnitInput } from './types.ts';
import { IDLE, moveBy, pushed, towards } from './units.ts';
import { offGround } from './walks.ts';

const N = SIEGE_NIGHT;
/** Twenty-four directions round a camp (no trig in the sim). */
const ROUND: readonly (readonly [number, number])[] = ((): [number, number][] => {
  const [a, b, c, d] = [0.258819, 0.5, 0.707107, 0.866025];
  const e = 0.965926;
  const quarter: [number, number][] = [[1, 0], [e, a], [d, b], [c, c], [b, d], [a, e]];
  return [0, 1, 2, 3].flatMap((k) => quarter.map(([x, z]): [number, number] => (k === 0 ? [x, z] : k === 1 ? [-z, x] : k === 2 ? [-x, -z] : [z, -x])));
})();

const d2 = (ax: number, az: number, bx: number, bz: number): number => (ax - bx) ** 2 + (az - bz) ** 2;
const cm = (n: number): number => Math.round(n * 100) / 100;

/** Is it the hours they sleep? */
export function bedtime(tick: number): boolean {
  const h = hourOf(tick);
  return h >= N.from || h < N.to;
}

/** Ground a man can lie on. */
function open(s: SimState, land: ArrayLike<number>, x: number, z: number): boolean {
  const [tx, ty] = [tileOfMetres(x), tileOfMetres(z)];
  return inGrid(tx, ty) && !land[tileIndex(tx, ty)] && !s.grid[tileIndex(tx, ty)];
}

/** They lie down: a few stay up as guards (men whose torches show, first), the rest get a place round the fire each, clear of the engines. */
function lieDown(s: SimState, raid: Raid, camp: NightCamp, men: Unit[]): void {
  const axes = men.filter((u) => u.role === 'axe');
  const torches = axes.filter((u) => hasTorch(u));
  camp.watch = [...torches, ...axes.filter((u) => !torches.includes(u))].slice(0, N.guards(men.length)).map((u) => u.id);
  const land = landBlocked(s);
  const engines = s.units.filter((u) => u.raid === raid.id && u.kind === 'ram' && u.hp > 0);
  const spots: [number, number][] = [];
  for (const [r, every] of N.beds) for (let k = 0; k < ROUND.length; k += every) {
    const x = raid.gx + ROUND[k]![0] * r;
    const z = raid.gz + ROUND[k]![1] * r;
    if (open(s, land, x, z) && clearLine(s, raid.gx, raid.gz, x, z) && !engines.some((e) => d2(e.x, e.z, x, z) < N.room ** 2)) spots.push([x, z]);
  }
  camp.beds = [];
  for (const u of men) {
    if (camp.watch.includes(u.id)) continue;
    let best = -1;
    for (let i = 0; i < spots.length; i++) if (best < 0 || d2(u.x, u.z, ...spots[i]!) < d2(u.x, u.z, ...spots[best]!)) best = i;
    // No room left: he lies where he is.
    const [x, z] = best < 0 ? [u.x, u.z] : spots.splice(best, 1)[0]!;
    camp.beds.push({ id: u.id, x: cm(x), z: cm(z) });
  }
  camp.asleep = true;
  camp.shout = -1;
}

function wake(camp: NightCamp): void {
  camp.asleep = false;
  camp.beds = [];
}

/** Once a tick while the army is camped: it lies down at night when nobody is about, and gets up at dawn, at a shout, when it's hurt, or when soldiers come near. */
export function stepCamp(s: SimState, raid: Raid, men: Unit[]): void {
  const camp = (raid.camp ??= { asleep: false, watch: [], shout: -1, calm: s.tick, hp: 0, beds: [] });
  let hp = 0;
  for (const u of men) hp += u.hp;
  for (const u of s.units) if (u.kind === 'ram' && u.raid === raid.id && u.hp > 0 && !isAlight(raid, u)) hp += u.hp;
  // (An engine set alight leaves the sum: that isn't a blow, and `kindle` gives the alarm.)
  const hurt = hp < camp.hp - 1e-6;
  camp.hp = hp;
  const gen = theGeneral(s);
  const near = (u: Unit, r: number): boolean => d2(u.x, u.z, raid.gx, raid.gz) < r * r;
  const army = soldiersOut().some((m) => m.hp > 0 && near(m, N.hears));
  if (!camp.asleep) {
    if (hurt || army || (gen && near(gen, N.leash))) camp.calm = s.tick;
    if (s.tick - camp.calm < N.settle) return;
    camp.shout = -1;
    if (bedtime(s.tick)) lieDown(s, raid, camp, men);
    return;
  }
  if (!bedtime(s.tick) || hurt || army) {
    camp.calm = s.tick;
    // Struck by him: they come for him; at dawn or for soldiers they just get up.
    if (hurt && gen && near(gen, N.leash)) camp.shout = s.tick;
    wake(camp);
    return;
  }
  if (camp.shout < 0 && gen && men.some((u) => camp.watch.includes(u.id) && sees(s, raid, u, gen))) {
    camp.shout = s.tick + N.shout;
    emit(s, 'sortieSeen', 'A guard has seen the general! The camp is waking.');
  }
  if (camp.shout >= 0 && s.tick >= camp.shout) {
    camp.calm = s.tick;
    wake(camp);
  }
}

const theGeneral = (s: SimState): Unit | undefined => (s.general.unit < 0 ? undefined : s.units.find((u) => u.id === s.general.unit && u.hp > 0));

/** Where guard `u` should be on the round now, and the way he looks (normalized). */
function post(s: SimState, raid: Raid, camp: NightCamp, u: Unit): { x: number; z: number; fx: number; fz: number } {
  const k = camp.watch.indexOf(u.id);
  const at = s.tick / N.stride + (k * ROUND.length) / camp.watch.length;
  const i = Math.floor(at);
  const [a, b] = [ROUND[i % ROUND.length]!, ROUND[(i + 1) % ROUND.length]!];
  const part = at - i;
  const [fx, fz] = [b[0] - a[0], b[1] - a[1]];
  const l = Math.sqrt(fx * fx + fz * fz);
  return { x: raid.gx + (a[0] + fx * part) * N.ring, z: raid.gz + (a[1] + fz * part) * N.ring, fx: fx / l, fz: fz / l };
}

/** Does the general stand in light, as the camp's guards see it: his own torch, any light, or their fire? */
export const inLight = (s: SimState, raid: Raid, gu: Unit): boolean =>
  torchLit(s.general) || isLit(s, gu.x, gu.z) || d2(gu.x, gu.z, raid.gx, raid.gz) < N.fire ** 2;

/** Does this guard see him: anywhere close by, or farther off in light, ahead of him, with nothing between? `more`: from how much farther (for the eye's warning). */
export function sees(s: SimState, raid: Raid, u: Unit, gu: Unit, more = 1): boolean {
  if (u.hp <= 0 || offGround(gu)) return false;
  const d = Math.sqrt(d2(gu.x, gu.z, u.x, u.z));
  const close = (s.general.mounted ? N.hoofs : N.close) * more;
  if (d > Math.max(close, N.sight * more)) return false;
  if (d > close) {
    if (!inLight(s, raid, gu)) return false;
    const p = post(s, raid, raid.camp!, u);
    if ((gu.x - u.x) * p.fx + (gu.z - u.z) * p.fz < N.ahead * d) return false;
  }
  return clearLine(s, u.x, u.z, gu.x, gu.z);
}

/** The siege camp the general is near by night, or undefined. */
const campNear = (s: SimState, gu: Unit): Raid | undefined =>
  isNight(s.tick)
    ? s.raids.filter((r) => !r.done && r.siege > 0 && r.phase === 'gather' && !!r.camp && d2(gu.x, gu.z, r.gx, r.gz) < N.eye ** 2)
      .sort((a, b) => d2(gu.x, gu.z, a.gx, a.gz) - d2(gu.x, gu.z, b.gx, b.gz))[0] // 32: there may be two
    : undefined;

/** The eye on his screen: null away from a night camp, else 0 nobody can see him, 1 he's in light or nearly seen, 2 they know he's there. */
export function watched(s: SimState): 0 | 1 | 2 | null {
  const gu = theGeneral(s);
  const raid = gu && campNear(s, gu);
  if (!gu || !raid) return null;
  const camp = raid.camp!;
  if (camp.shout >= 0) return 2;
  if (!camp.asleep) return bedtime(s.tick) ? 1 : null; // up, but nobody has seen him
  if (inLight(s, raid, gu)) return 1;
  return s.units.some((u) => u.raid === raid.id && camp.watch.includes(u.id) && sees(s, raid, u, gu, N.warn)) ? 1 : 0;
}

/** A man of a sleeping camp: to his bed and still, or on his round; null: he's a guard who has seen the general, and fights as usual. */
export function kipBrain(s: SimState, u: Unit, raid: Raid, px: number, pz: number): UnitInput | null {
  const camp = raid.camp!;
  if (!camp.watch.includes(u.id)) {
    const bed = camp.beds.find((b) => b.id === u.id);
    if (!bed || atBed(u, bed)) return IDLE;
    // A man who can't get there (an engine in the way) lies down where the crowd leaves him.
    const i = towards(u, bed.x, bed.z);
    return { mx: i.mx * N.easy, mz: i.mz * N.easy, attack: -1 };
  }
  if (camp.shout >= 0) return null;
  const p = post(s, raid, camp, u);
  const d = Math.sqrt(d2(p.x, p.z, u.x, u.z));
  if (d < 0.05) return IDLE;
  // At the round's own pace, faster only while he catches up.
  const k = Math.min(1, d / (RAIDER.speed * DT * 8));
  return pushed({ mx: ((p.x - u.x) / d) * k, mz: ((p.z - u.z) / d) * k, attack: -1 }, px, pz);
}

const atBed = (u: Unit, b: { x: number; z: number }): boolean => d2(u.x, u.z, b.x, b.z) < 0.35 ** 2;

/** Is he lying asleep? (For the drawing.) */
export function lies(raid: Raid | undefined, u: Unit): boolean {
  const bed = raid?.camp?.asleep ? raid.camp.beds.find((b) => b.id === u.id) : undefined;
  return !!bed && atBed(u, bed);
}

/** Asleep, and nobody has seen the general. (For the drawing: its guards don't take up a fighting stance.) */
export const unaware = (raid: Raid | undefined): boolean => !!raid?.camp?.asleep && raid.camp.shout < 0;

/** A camp that knows he's there comes for him on foot, not far from its fire; null: not this man, or he's away. */
export function chase(s: SimState, u: Unit, raid: Raid, gu: Unit, px: number, pz: number): UnitInput | null {
  if (!raid.camp || raid.camp.shout < 0 || raid.phase !== 'gather' || (u.role !== 'axe' && u.role !== 'torch')) return null;
  if (offGround(gu) || d2(gu.x, gu.z, raid.gx, raid.gz) > N.leash ** 2 || !clearLine(s, u.x, u.z, gu.x, gu.z)) return null;
  const dx = gu.x - u.x;
  const dz = gu.z - u.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 1e-6) return IDLE;
  // As fast as they rush him close to (applyInput walks them, this adds the rest).
  const more = Math.max(0, RAIDER_MELEE.rush - RAIDER.speed) * DT;
  moveBy(s, u, (dx / d) * more, (dz / d) * more);
  return { mx: dx / d + px * CROWD.push, mz: dz / d + pz * CROWD.push, attack: -1 };
}

// ---------- setting an engine alight ----------

export const isAlight = (raid: Raid, u: Unit): boolean => raid.alight.some((a) => a.id === u.id);

/** The engine in front of him he could set alight: a camped siege's, by night. */
export function kindleAt(s: SimState, u: Unit): Unit | null {
  if (!isNight(s.tick) || offGround(u)) return null;
  const g = s.general;
  let best: Unit | null = null;
  let bd = Infinity;
  for (const e of s.units) {
    if (e.kind !== 'ram' || e.hp <= 0) continue;
    const d = d2(e.x, e.z, u.x, u.z);
    const reach = e.engine === 'trebuchet' ? N.reachBig : N.reach;
    if (d >= bd || d > reach * reach || (e.x - u.x) * g.fx + (e.z - u.z) * g.fz < 0) continue;
    const raid = s.raids.find((r) => r.id === e.raid);
    if (raid && raid.siege > 0 && raid.phase === 'gather' && !isAlight(raid, e)) (best = e), (bd = d);
  }
  return best;
}

/** One tick of his with E held or not, at engine `e` or nowhere near one. True while he's at it: his hands are busy. */
export function kindle(s: SimState, e: Unit | null, inp: GeneralInput): boolean {
  const g = s.general;
  if (!e || !inp.held || g.mounted || g.burnt || g.stagger > 0 || g.swing >= 0 || handsFull(g)) {
    g.kindle = 0;
    return false;
  }
  // The torch comes out by itself, and with it a weapon that leaves a hand for it.
  if (!ONE_HANDED.has(g.weapon)) g.weapon = 'sword';
  g.torch = true;
  g.draw = 0;
  g.blocking = false;
  if (++g.kindle < N.hold) return true;
  g.kindle = 0;
  g.burnt = true;
  const raid = s.raids.find((r) => r.id === e.raid)!;
  raid.alight.push({ id: e.id, left: N.burns });
  const camp = raid.camp;
  if (camp) {
    if (camp.asleep) camp.shout = camp.shout < 0 ? s.tick + N.blaze : Math.min(camp.shout, s.tick + N.blaze);
    else camp.shout = s.tick;
    camp.calm = s.tick;
  }
  emit(s, 'sortieFire', `The ${e.engine === 'tower' ? 'siege tower' : e.engine || 'ram'} is alight! The camp is waking: run!`);
  return true;
}

/** Once a tick: what he set alight burns down. */
export function stepAlight(s: SimState, raid: Raid): void {
  if (!raid.alight.length) return;
  for (const a of raid.alight) {
    const u = s.units.find((o) => o.id === a.id && o.hp > 0);
    if (!u) {
      a.left = 0;
      continue;
    }
    u.hp = a.left <= 1 ? 0 : (u.hp * (a.left - 1)) / a.left;
    a.left--;
    if (u.hp <= 0) emit(s, 'siege', `The besiegers' ${u.engine === 'tower' ? 'siege tower' : u.engine || 'ram'} has burned down.`, u);
  }
  raid.alight = raid.alight.filter((a) => a.left > 0);
}
