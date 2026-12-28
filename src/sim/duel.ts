// 34: a warlord fighting the general. He has two blows: a quick one, which a shield stops, and a heavy one, which breaks any guard
// but falls where he aimed it: step aside, and he stands open for a moment. Each of the four has his own reach, pace and
// weight (DUEL in config.ts). general.ts raiderVsGeneral hands a warlord over to lordVsGeneral; staggers and floors are its own.
// Soldiers meet his ordinary blows (sim.ts). Pure: no DOM, no clock.

import { DUEL, GENERAL, HORSEBACK, RAIDER, RAIDER_MELEE, CROWD, DT } from './config.ts';
import { chiefOf } from './chiefs.ts';
import { clearLine, hitGeneral } from './general.ts';
import { hash2 } from './rng.ts';
import type { SimState, Unit, UnitInput, Warlord } from './types.ts';
import { IDLE, moveBy } from './units.ts';

/** His next blow: quick ones, then sooner or later a heavy one. Never a heavy one first, nor from the saddle. */
function pick(s: SimState, r: Unit, w: Warlord): 'quick' | 'heavy' {
  if (r.role === 'rider' || w.blows === 0) return 'quick';
  return w.blows >= DUEL.most || hash2(s.seed + s.tick, 3400 + r.id) < DUEL.chance ? 'heavy' : 'quick';
}

/** The part of the general's blade that gets past his guard: hit him just after a blow of his, or when he's open. */
export function pastGuard(s: SimState, r: Unit): number {
  const w = r.kind === 'raider' ? chiefOf(s, r) : undefined;
  if (!w || r.role === 'rider' || r.timer < 0 || s.tick < w.open || r.attackCd > DUEL.lords[w.id].cooldown * DUEL.guard) return 1;
  return DUEL.parry;
}

/** One tick of his fight; null: the general is out of his sight, and he goes on as he would. */
export function lordVsGeneral(s: SimState, r: Unit, w: Warlord, gu: Unit, px: number, pz: number): UnitInput | null {
  const k = DUEL.lords[w.id];
  const dx = gu.x - r.x;
  const dz = gu.z - r.z;
  const far = Math.sqrt(dx * dx + dz * dz);
  const d = Math.max(0, far - (s.general.mounted ? HORSEBACK.body : 0));
  const stand = Math.max(RAIDER_MELEE.standOff, k.quick.reach - 0.5);
  const close = (v: number): void => { if (!r.up && far > 1e-6) moveBy(s, r, (dx / far) * v * DT, (dz / far) * v * DT); };
  if (r.timer > 0) {
    const heavy = w.blow === 'heavy';
    const b = heavy ? k.heavy : k.quick;
    r.timer--;
    // The heavy one's place is fixed: from here he can be stepped round.
    if (heavy && r.timer <= DUEL.lock && w.ax === 0 && w.az === 0) [w.ax, w.az] = far > 1e-6 ? [dx / far, dz / far] : [0, 1];
    if (r.timer > 0) {
      if (d > stand && (!heavy || r.timer > DUEL.lock)) close(RAIDER_MELEE.rush);
      return IDLE;
    }
    const met = d <= b.reach && (!heavy || far < GENERAL.radius || dx * w.ax + dz * w.az >= DUEL.cos * far);
    if (met) hitGeneral(s, r, gu, d, { hits: b.hits, heavy, burns: k.burns });
    w.blows = heavy ? 0 : w.blows + 1;
    r.attackCd = k.cooldown;
    if (heavy && !met) w.open = s.tick + (r.attackCd = k.open);
    return IDLE;
  }
  if (s.tick < w.open) return IDLE;
  if (d > RAIDER_MELEE.aggro || (!r.up && !clearLine(s, r, gu))) return null;
  if (d <= k.quick.reach && r.attackCd === 0) {
    w.blow = pick(s, r, w);
    w.ax = w.az = 0;
    r.timer = k[w.blow].windup;
    return IDLE;
  }
  const c = CROWD.push;
  if (d <= stand || far < 1e-6) return { mx: px * c, mz: pz * c, attack: -1 };
  if (r.role !== 'rider' && d > k.quick.reach) close(Math.max(0, RAIDER_MELEE.rush - RAIDER.speed));
  return { mx: dx / far + px * c, mz: dz / far + pz * c, attack: -1 };
}
