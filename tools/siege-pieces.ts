// 8a: the siege's set pieces, one per engine: a stone fort without shooters, a small siege army with only
// that engine, and whether it did its job. Run by `siege-check --pieces` and by test/siege.test.ts.
import { ENGINE, RAIDERS, SIEGE, SIEGE_SHOT, TICK_HZ, type SiegeEngine } from '../src/sim/config.ts';
import { distToBuilding } from '../src/sim/grid.ts';
import { isDefence } from '../src/sim/siege.ts';
import { spawnSquad } from '../src/sim/army.ts';
import { step } from '../src/sim/sim.ts';
import { OUTER_RING, siegeFort } from '../src/sim/town.ts';
import type { Raid, SimState, Unit } from '../src/sim/types.ts';

export interface Piece { name: string; ok: boolean; say: string }

/** 9l: the set pieces' own armies by year, so tuning the sieges doesn't restage them. */
const PIECE_MEN = [9, 20, 32, 50];

/** A siege army at the fort's `edge` with only these engines and ladders; axes only, unless `all`. */
export function besiege(s: SimState, edge: number, engines: SiegeEngine[], ladders: number, year = 3, all = false): Raid {
  const table = SIEGE as { men: readonly number[] };
  const men = table.men;
  table.men = PIECE_MEN;
  step(s, [{ t: 'raid', size: 1, edge, siege: year, ...(all ? {} : { mix: [] }) }]);
  table.men = men;
  const r = s.raids[s.raids.length - 1]!;
  r.engines = engines;
  r.ladders = ladders;
  return r;
}

const secs = (n: number): number => n * TICK_HZ;
const raiders = (s: SimState): Unit[] => s.units.filter((u) => u.kind === 'raider' && u.hp > 0);
const lost = (s: SimState, kind: string, n0: number): number => n0 - s.buildings.filter((b) => b.kind === kind).length;
const many = (s: SimState, kind: string): number => s.buildings.filter((b) => b.kind === kind).length;
/** Steps until `done` or `max` seconds into it; true if done. */
function until(s: SimState, max: number, done: () => boolean): boolean {
  for (let i = 0; i < secs(max) && s.outcome === 'playing'; i++) {
    step(s);
    if (done()) return true;
  }
  return false;
}
const inside = (u: Unit): boolean => {
  const { min, max } = OUTER_RING.closed;
  return u.x > (min + 1) * 2 && u.x < max * 2 && u.z > (min + 1) * 2 && u.z < max * 2;
};
/** Straight to the assault, once the camp is up and everything in it is built. */
function assault(s: SimState, r: Raid): void {
  until(s, 200, () => r.phase === 'gather');
  until(s, 200, () => !s.units.some((u) => u.kind === 'ram' && u.timer > 0));
  r.until = s.tick;
  until(s, 5, () => r.phase === 'assault');
}

function ladders(): Piece {
  const s = siegeFort(1);
  const r = besiege(s, 0, [], 3);
  assault(s, r);
  let up = 0;
  const over = until(s, 150, () => {
    up = Math.max(up, raiders(s).filter((u) => u.up).length);
    return raiders(s).filter((u) => !u.up && u.climbTo < 0 && u.tw < 0 && inside(u)).length >= 3;
  });
  return { name: 'ladders', ok: over && up >= 1, say: `${r.climbs.length} ladders, ${up} on the walk at once, ${raiders(s).filter(inside).length} inside, ${s.stats.buildingsLost} buildings lost` };
}

/** Whether a ladder falls and blades meet up there is a matter of luck in any one fight: one of four forts will do. */
function pushed(): Piece {
  let p = pushedAt(1);
  for (let k = 2; k <= 4 && !p.ok; k++) p = pushedAt(k);
  return p;
}

function pushedAt(seed: number): Piece {
  const s = siegeFort(seed);
  const { min } = OUTER_RING.closed;
  const mid = OUTER_RING.closed.min + 8;
  const q = spawnSquad(s, 'pike', 10, mid * 2 + 1, min * 2 + 8);
  for (let i = 0; i < 2; i++) step(s);
  step(s, [{ t: 'order', squad: q?.id ?? s.squads[0]!.id, order: 'walls', x: mid * 2 + 1, z: min * 2 + 1 }]);
  until(s, 60, () => false);
  const men = s.units.filter((u) => u.kind === 'soldier' && u.up).length;
  const r = besiege(s, 0, [], 3, 4, true); // year 4's men, archers and slingers among them
  assault(s, r);
  let falls = 0;
  let fought = false;
  const hp = new Map<number, number>();
  until(s, 120, () => {
    for (const l of s.ladders) falls = Math.max(falls, l.falls);
    // Hurt or killed up on the walk, where only blades (and no archer) can have done it.
    for (const u of s.units) if (u.kind === 'raider' && u.up) hp.set(u.id, Math.min(u.hp, hp.get(u.id) ?? u.hp));
    for (const [id, h] of hp) if (h < RAIDERS.axe.hp && h > 0 || !s.units.some((u) => u.id === id)) fought = true;
    return falls > 0 && fought;
  });
  return { name: 'ladder pushed, fight on the walk', ok: men >= 6 && falls > 0 && fought, say: `${men} pikemen up top; ladders pushed over: ${falls > 0 ? 'yes' : 'no'}; fought up there: ${fought ? 'yes' : 'no'}` };
}

function ram(): Piece {
  const s = siegeFort(1);
  const n = many(s, 'gate');
  const r = besiege(s, 2, ['ram'], 0);
  assault(s, r);
  // Only the ram: the men stay out of it.
  for (const u of raiders(s)) if (u !== raiders(s)[0]) u.hp = 0;
  r.men = 1;
  const t0 = s.tick;
  const ok = until(s, 220, () => lost(s, 'gate', n) > 0);
  return { name: 'ram', ok, say: ok ? `the gatehouse fell ${Math.round((s.tick - t0) / TICK_HZ)} s into the assault` : 'the gate held' };
}

function tower(): Piece {
  const s = siegeFort(1);
  const r = besiege(s, 0, ['tower'], 0);
  assault(s, r);
  const t0 = s.tick;
  const docked = until(s, 200, () => s.ladders.some((l) => l.tower >= 0));
  const at = Math.round((s.tick - t0) / TICK_HZ);
  const men = new Set<number>();
  until(s, 40, () => {
    for (const u of raiders(s)) if (u.up || u.climbTo >= 0) men.add(u.id); // on the wall, or on his way over it
    return men.size >= 10;
  });
  const up = men.size;
  return { name: 'siege tower', ok: docked && up >= 10, say: `${docked ? `at the wall after ${at} s` : 'never got there'}, ${up} men over the wall by it within 40 s` };
}

function catapult(): Piece {
  const s = siegeFort(1);
  const n = many(s, 'wall');
  const r = besiege(s, 0, ['catapult'], 0);
  assault(s, r);
  for (const u of raiders(s)) if (u !== raiders(s)[0]) u.hp = 0;
  r.men = 1;
  const man = raiders(s)[0]!;
  const t0 = s.tick;
  const ok = until(s, 220, () => {
    man.x = r.gx; // the last man stays in camp
    man.z = r.gz;
    return lost(s, 'wall', n) > 0;
  });
  return { name: 'catapult', ok, say: ok ? `broke a stone wall ${Math.round((s.tick - t0) / TICK_HZ)} s into the assault` : 'the wall held' };
}

function trebuchet(): Piece {
  const s = siegeFort(1);
  const { min } = OUTER_RING.closed;
  step(s, [{ t: 'build', kind: 'house', x: min + 3, y: min + 3 }, { t: 'build', kind: 'house', x: min + 11, y: min + 3 }]);
  for (const b of s.buildings) b.work = 0;
  const hp0 = s.buildings.filter(isDefence).reduce((a, b) => a + b.hp, 0);
  const r = besiege(s, 0, ['trebuchet'], 0);
  until(s, 200, () => r.phase === 'gather');
  until(s, 200, () => !s.units.some((o) => o.kind === 'ram' && o.timer > 0));
  r.until = 1e9; // it throws from the camp, assault or not
  const u = s.units.find((o) => o.engine === 'trebuchet');
  if (!u) return { name: 'trebuchet', ok: false, say: 'never built' };
  const near = Math.min(...s.buildings.filter(isDefence).map((b) => distToBuilding(b, u.x, u.z)));
  let fire = false;
  until(s, 200, () => (fire ||= s.buildings.some((b) => b.fire > 0)) && false);
  const hurt = Math.round(hp0 - s.buildings.filter(isDefence).reduce((a, b) => a + b.hp, 0));
  const reach = Math.max(ENGINE.ballista.range, ENGINE.catapult.range);
  return { name: 'trebuchet', ok: near > reach && hurt >= 2 * SIEGE_SHOT.trebuchet.wall && fire, say: `${near.toFixed(0)} m from the nearest wall (your engines reach ${reach} m), ${hurt} harm to the walls, set something alight: ${fire ? 'yes' : 'no'}` };
}

/** Engines can be stopped: a siege tower by ballistas on its way, a trebuchet by riders. */
function stopped(): Piece[] {
  const s = siegeFort(1, 4);
  const r = besiege(s, 0, ['tower'], 0);
  assault(s, r);
  const hp0 = SIEGE.hp.tower;
  const u = s.units.find((o) => o.engine === 'tower')!;
  until(s, 200, () => u.hp <= 0 || s.ladders.length > 0);
  const a = { name: 'siege tower under ballistas', ok: u.hp < hp0 - 100, say: `${Math.max(0, Math.round(u.hp))} of ${hp0} hp left when it ${s.ladders.length ? 'docked' : 'stopped'}` };

  const t = siegeFort(2);
  const c = besiege(t, 0, ['trebuchet'], 0, 1);
  until(t, 200, () => c.phase === 'gather');
  const e = t.units.find((o) => o.engine === 'trebuchet')!;
  spawnSquad(t, 'cavalry', 12, e.x, e.z + 45);
  step(t);
  step(t, [{ t: 'order', squad: t.squads[0]!.id, order: 'attack', x: e.x, z: e.z }]);
  const down = until(t, 110, () => e.hp <= 0);
  return [a, { name: 'trebuchet ridden down', ok: down, say: down ? `gone, ${t.units.filter((o) => o.kind === 'soldier').length} of 12 riders left, ${raiders(t).length} of ${c.men} besiegers` : `it still has ${Math.round(e.hp)} hp` }];
}

export const PIECES: Record<string, () => Piece[]> = {
  ladders: () => [ladders()], pushed: () => [pushed()], ram: () => [ram()], tower: () => [tower()],
  catapult: () => [catapult()], trebuchet: () => [trebuchet()], stopped,
};

if (process.argv[1]?.endsWith('siege-pieces.ts')) {
  const want = process.argv.slice(2);
  for (const [k, f] of Object.entries(PIECES)) if (!want.length || want.includes(k)) for (const p of f()) console.log(`${p.ok ? 'ok ' : 'NOT'} ${p.name}: ${p.say}`);
}
