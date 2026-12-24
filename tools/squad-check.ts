// M7's check: squads in set pieces over seeds, each with what should happen and what did.
// Usage: node tools/squad-check.ts [seeds=6] [--only=A|B|...] [--verbose]
//
//   A  Hold the line: 12 spears across a band's road to the keep, vs the same band with no squad.
//   B  Archers screen: 12 spears with 10 archers behind them on hold.
//   C  Too few: 6 swords against 20 raiders break, fall back to the keep and rally.
//   D  Flank: spears hold a band's front; a sword squad's charge swings round to its side.
//   E  Man the walls: spears on the walls of the closed ring vs the bare ring.
//   F  Guard the gate: swords inside the gate against a band with a ram.
//   G  Clear a camp: a sword squad clears the nearest bandit camp; the region can then be claimed.
//   H  Recruit: a barracks turns villagers into a squad, paying its kit, never below the reserve.
//   J  7j archers on a stone wall walk: the closed ring's north wall in stone with a stair tower (7m);
//      archers manning it go up through it and shoot over it, vs the same archers behind the palisade.
//   I  7j archers in towers: two fire lookouts in the open; archers up them vs the same archers on the ground beside them.
//   K  7m a mixed wall: swords, then archers, sent up onto the same stone wall by one stair tower. Archers take
//      the first pick of posts, the swords fill the gaps and strike down; vs the archers alone.
//   L  7h mock battles, 10 against 10 on open ground, both charging: pikes beat cavalry, cavalry beat archers (who
//      stand and shoot), knights beat pikes; a rider's armour helps him.
//   M  8c strongholds: a full army (12 knights, 12 pikemen, 10 archers, 8 cavalry) sent at a warlord's stronghold takes
//      it most times, at its size in year 1 and at its largest; one squad of 12 knights doesn't. One stronghold a seed, the lords in turn.
//   N  9v shield wall: 12 knights under 12 archers' arrows, shields locked vs standing easy; and what it costs them against axes.
//   O  9v volley: 12 archers at 24 raiders standing in a crowd, and at the same men spread out, vs each archer
//      picking his own mark; and at a crowd only a volley reaches.
//   P  9v charge: 10 knights, then 10 cavalry, charging 16 axes vs told to attack.
//   Q  9v brace: 10 horsemen ride at 12 pikemen: braced by themselves, told to, and not at all; and what it costs them against axes.
//   Determinism: scenario A twice gives the same hash.

import { BRACE, HOLD, RAIDER, RAIDERS, RAM, SOLDIER, TICK_HZ, TILE, type LordId, type RaiderRole, type SquadType, type Tactic } from '../src/sim/config.ts';
import { keepOf } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { step } from '../src/sim/sim.ts';
import { newRaid } from '../src/sim/raids.ts';
import { addBuilding, addRaider, addVillager, createState } from '../src/sim/state.ts';
import { fullHp } from '../src/sim/army.ts';
import { claimProblem } from '../src/sim/territory.ts';
import { siegeTown, OUTER_RING } from '../src/sim/town.ts';
import { finishAll } from '../src/sim/economy.ts';
import { toStone } from '../src/sim/walls.ts';
import { onTop } from '../src/sim/walks.ts';
import type { Command, Raid, SimState, Squad, Unit } from '../src/sim/types.ts';
import { valleyFor } from '../src/sim/valley.ts';
import { holdsOf } from '../src/sim/holds.ts';
import { addHoldMen } from '../src/sim/warlords.ts';

/** An open field round the keep, no raids on the schedule. */
export function field(seed: number): SimState {
  const s = createState(seed, { territory: false });
  s.nextRaid = 1e6;
  return s;
}

export function keepCentre(s: SimState): [number, number] {
  const k = keepOf(s)!;
  return [(k.x + 1.5) * TILE, (k.y + 1.5) * TILE];
}

/** A raid band of n raiders (and rams) bunched round (x, z). */
export function band(s: SimState, n: number, x: number, z: number, rams = 0): Raid {
  const raid = newRaid(s, n, rams);
  const cols = Math.ceil(Math.sqrt(n * 2));
  for (let k = 0; k < n; k++) addRaider(s, x + ((k % cols) - (cols - 1) / 2) * 1.6, z + Math.floor(k / cols) * 1.6, RAIDER.hp, raid.id);
  for (let k = 0; k < rams; k++) addRaider(s, x + (k - (rams - 1) / 2) * 4, z + Math.ceil(n / cols) * 1.6 + 2, RAM.hp, raid.id, 'ram');
  return raid;
}

export function squadOut(s: SimState, type: SquadType, size: number, x: number, z: number, fx = 0, fz = -1): Squad {
  step(s, [{ t: 'squad', type, size, x, z, fx, fz }]);
  return s.squads[s.squads.length - 1]!;
}

export const menOf = (s: SimState, q: Squad): Unit[] => s.units.filter((u) => u.kind === 'soldier' && u.squad === q.id);
const raidersLeft = (s: SimState): number => s.units.filter((u) => (u.kind === 'raider' || u.kind === 'ram') && u.hp > 0).length;
const keepHp = (s: SimState): number => keepOf(s)?.hp ?? 0;

/** Runs until no raider is left or `seconds` pass; `each` sees every tick. */
export function runFor(s: SimState, seconds: number, each?: (s: SimState) => void): void {
  const end = s.tick + seconds * TICK_HZ;
  while (s.tick < end && s.outcome === 'playing') {
    step(s);
    each?.(s);
    if (s.raids.length > 0 && raidersLeft(s) === 0 && s.raids.every((r) => r.done)) break;
  }
}

interface Row {
  name: string;
  expect: string;
  pass: boolean;
  got: string;
}

// ---- The scenarios ----

/** A: a band walks at the keep from the north; 12 spears stand 18 m out across its road. */
export function holdLine(seed: number, squad: boolean): { killed: number; lost: number; keepDmg: number; hash: string } {
  const s = field(seed);
  const [kx, kz] = keepCentre(s);
  const q = squad ? squadOut(s, 'pike', 12, kx, kz - 18, 0, -1) : null;
  const hp0 = keepHp(s);
  band(s, 12, kx + ((seed % 5) - 2), kz - 50);
  runFor(s, 120);
  const killed = 12 - raidersLeft(s);
  return { killed, lost: q ? q.lost : 0, keepDmg: hp0 - keepHp(s), hash: hashState(s) };
}

function scenarioA(seeds: number): Row[] {
  let killedQ = 0;
  let lostQ = 0;
  let dmgQ = 0;
  let dmgNo = 0;
  let bad = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const w = holdLine(seed, true);
    const wo = holdLine(seed, false);
    killedQ += w.killed;
    lostQ += w.lost;
    dmgQ += w.keepDmg;
    dmgNo += wo.keepDmg;
    if (w.killed < 12 || w.lost >= 6 || w.keepDmg > 0) bad++;
  }
  return [{
    name: 'A hold the line',
    expect: '12 spears stop 12 raiders before the keep, losing under half',
    pass: bad === 0 && dmgNo > 0,
    got: `killed ${(killedQ / seeds).toFixed(1)}/12, spears lost ${(lostQ / seeds).toFixed(1)}, keep damage ${(dmgQ / seeds).toFixed(0)} (no squad: ${(dmgNo / seeds).toFixed(0)}), bad seeds ${bad}`,
  }];
}

/** B: as A with 10 archers holding near the spears; they should stand behind the line and lose few. */
function scenarioB(seeds: number): Row[] {
  let behind = 0;
  let samples = 0;
  let archersLost = 0;
  let spearsLost = 0;
  let secsB = 0;
  let secsA = 0;
  let bad = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const s = field(seed);
    const [kx, kz] = keepCentre(s);
    const sp = squadOut(s, 'pike', 12, kx, kz - 18, 0, -1);
    const ar = squadOut(s, 'archer', 10, kx + 6, kz - 10, 0, -1);
    // Let them form up first.
    runFor(s, 6);
    band(s, 12, kx + ((seed % 5) - 2), kz - 60);
    const t0 = s.tick;
    runFor(s, 120, (st) => {
      if (st.tick % 15) return;
      const spear = menOf(st, sp);
      if (!spear.length) return;
      const frontZ = Math.min(...spear.map((u) => u.z));
      for (const a of menOf(st, ar)) {
        samples++;
        if (a.z > frontZ + 1.5) behind++;
      }
    });
    secsB += (s.tick - t0) / TICK_HZ;
    archersLost += ar.lost;
    spearsLost += sp.lost;
    if (raidersLeft(s) > 0) bad++;
    const a = field(seed);
    squadOut(a, 'pike', 12, kx, kz - 18, 0, -1);
    runFor(a, 6);
    band(a, 12, kx + ((seed % 5) - 2), kz - 60);
    const a0 = a.tick;
    runFor(a, 120);
    secsA += (a.tick - a0) / TICK_HZ;
  }
  const share = samples ? behind / samples : 0;
  return [{
    name: 'B archers screen',
    expect: 'archers stand behind the spears (90%+ of the time), lose 1 or fewer, and the fight ends sooner',
    pass: share >= 0.9 && archersLost / seeds <= 1 && bad === 0 && secsB < secsA,
    got: `behind the line ${(share * 100).toFixed(0)}%, archers lost ${(archersLost / seeds).toFixed(1)}, spears lost ${(spearsLost / seeds).toFixed(1)}, fight ${(secsB / seeds).toFixed(0)} s (spears alone ${(secsA / seeds).toFixed(0)} s)`,
  }];
}

/** C: 6 swords charge 20 raiders: they should break, run, reach the keep and rally. */
function scenarioC(seeds: number): Row[] {
  let broke = 0;
  let rallied = 0;
  let wiped = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const s = field(seed);
    const [kx, kz] = keepCentre(s);
    const q = squadOut(s, 'knight', 6, kx, kz - 26, 0, -1);
    band(s, 20, kx, kz - 44);
    step(s, [{ t: 'order', squad: q.id, order: 'attack', x: kx, z: kz - 44 }]);
    let didBreak = false;
    let didRally = false;
    for (let i = 0; i < 90 * TICK_HZ && s.outcome === 'playing'; i++) {
      step(s);
      for (const e of s.events) {
        if (e.type === 'squadBroken') didBreak = true;
        if (e.type === 'squadRallied') didRally = true;
      }
      if (didRally) break;
    }
    if (didBreak) broke++;
    if (didRally) rallied++;
    if (!menOf(s, q).length) wiped++;
  }
  return [{
    name: 'C break and rally',
    expect: 'outnumbered swords break at half strength and rally at the keep',
    pass: broke === seeds && rallied >= Math.ceil(seeds * 0.5),
    got: `broke ${broke}/${seeds}, rallied ${rallied}/${seeds}, wiped out ${wiped}/${seeds}`,
  }];
}

/** D: spears hold; a sword squad charging the same band from behind the spears goes round its side. */
function scenarioD(seeds: number): Row[] {
  let flanked = 0;
  let side = 0;
  let killedAll = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const s = field(seed);
    const [kx, kz] = keepCentre(s);
    squadOut(s, 'pike', 12, kx, kz - 18, 0, -1);
    const sw = squadOut(s, 'knight', 8, kx, kz - 9, 0, -1);
    band(s, 24, kx, kz - 46);
    // Wait until the spears are holding the band, then charge.
    const close = (): boolean => menOf(s, s.squads[0]!).some((m) => s.units.some((e) => e.kind === 'raider' && (e.x - m.x) ** 2 + (e.z - m.z) ** 2 < 9));
    for (let i = 0; i < 40 * TICK_HZ && !close(); i++) step(s);
    const raiders = s.units.filter((u) => u.kind === 'raider');
    const cx = raiders.reduce((a, u) => a + u.x, 0) / raiders.length;
    const cz = raiders.reduce((a, u) => a + u.z, 0) / raiders.length;
    step(s, [{ t: 'order', squad: sw.id, order: 'attack', x: cx, z: cz }]);
    let planned = false;
    let maxSide = 0;
    runFor(s, 90, (st) => {
      if (sw.flanking) planned = true;
      const r = st.units.filter((u) => u.kind === 'raider' && u.hp > 0);
      if (!r.length) return;
      const bx = r.reduce((a, u) => a + u.x, 0) / r.length;
      // How far the sword banner swung out across the line of the fight.
      if (sw.flanking) maxSide = Math.max(maxSide, Math.abs(sw.ax - bx));
      void st;
    });
    if (planned) flanked++;
    if (maxSide >= 5) side++;
    if (raidersLeft(s) === 0) killedAll++;
  }
  return [{
    name: 'D flank',
    expect: 'the charge swings at least 5 m out to the band\'s side before going in',
    pass: flanked === seeds && side === seeds && killedAll === seeds,
    got: `flank planned ${flanked}/${seeds}, swung 5 m+ out ${side}/${seeds}, band destroyed ${killedAll}/${seeds}`,
  }];
}

/** E: the closed ring (no towers): a band vs bare walls, and vs 12 spears manning the north wall. */
function scenarioE(seeds: number): Row[] {
  let dmgBare = 0;
  let dmgMan = 0;
  let killedMan = 0;
  let killedBare = 0;
  let onPost = 0;
  let samples = 0;
  let lost = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    for (const manned of [false, true]) {
      const s = siegeTown('closed', seed);
      const o = OUTER_RING.closed;
      const [kx] = keepCentre(s);
      const wall0 = new Map(s.buildings.filter((b) => b.kind === 'wall' || b.kind === 'gate').map((b) => [b.id, b.hp]));
      let q: Squad | null = null;
      if (manned) {
        q = squadOut(s, 'pike', 12, kx, (o.min + 4) * TILE, 0, -1);
        step(s, [{ t: 'order', squad: q.id, order: 'walls', x: kx, z: o.min * TILE }]);
        runFor(s, 12);
      }
      band(s, 12, kx, (o.min - 14) * TILE);
      runFor(s, 90, (st) => {
        if (!q || st.tick % 15) return;
        for (const m of menOf(st, q)) {
          samples++;
          if (m.z < (o.min + 2) * TILE) onPost++;
        }
      });
      let dmg = 0;
      for (const [id, hp0] of wall0) dmg += hp0 - (s.buildings.find((b) => b.id === id)?.hp ?? 0);
      const killed = 12 - s.units.filter((u) => u.kind === 'raider').length;
      if (manned) {
        dmgMan += dmg;
        killedMan += killed;
        lost += q!.lost;
      } else {
        dmgBare += dmg;
        killedBare += killed;
      }
    }
  }
  return [{
    name: 'E man the walls',
    expect: 'spears on the wall kill the band over it with far less wall damage, and lose nobody',
    pass: dmgMan < dmgBare * 0.5 && killedMan >= killedBare && lost === 0 && onPost / Math.max(1, samples) > 0.8,
    got: `wall damage ${(dmgMan / seeds).toFixed(0)} manned vs ${(dmgBare / seeds).toFixed(0)} bare, killed ${(killedMan / seeds).toFixed(1)} vs ${(killedBare / seeds).toFixed(1)} in 90 s, men at the wall ${((onPost / Math.max(1, samples)) * 100).toFixed(0)}%, lost ${lost}`,
  }];
}

/** F: the closed ring; 10 swords guard the south gate against 8 raiders and a ram. */
function scenarioF(seeds: number): Row[] {
  let held = 0;
  let ramDead = 0;
  let dmgG = 0;
  let dmgB = 0;
  let keepLostB = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    for (const guarded of [false, true]) {
      const s = siegeTown('closed', seed);
      const o = OUTER_RING.closed;
      const [kx] = keepCentre(s);
      const gate = s.buildings.find((b) => b.kind === 'gate')!;
      if (guarded) {
        const q = squadOut(s, 'knight', 10, kx, (o.max - 4) * TILE, 0, 1);
        step(s, [{ t: 'order', squad: q.id, order: 'gate', x: (gate.x + 0.5) * TILE, z: (gate.y + 0.5) * TILE }]);
        runFor(s, 10);
      }
      // The ring and the keep: every hit point they lose.
      const hp0 = new Map(s.buildings.filter((b) => b.kind === 'wall' || b.kind === 'gate' || b.kind === 'keep').map((b) => [b.id, b.hp]));
      band(s, 8, (gate.x + 0.5) * TILE, (o.max + 14) * TILE, 1);
      runFor(s, 120);
      let dmg = 0;
      for (const [id, hp] of hp0) dmg += hp - (s.buildings.find((b) => b.id === id)?.hp ?? 0);
      if (guarded) {
        dmgG += dmg;
        if (s.buildings.some((b) => b.id === gate.id) && keepOf(s)) held++;
        if (!s.units.some((u) => u.kind === 'ram')) ramDead++;
      } else {
        dmgB += dmg;
        if (s.outcome === 'lost') keepLostB++;
      }
    }
  }
  return [{
    name: 'F guard the gate',
    expect: 'the gate and keep stand and the ram dies; far less damage than unguarded',
    pass: held === seeds && ramDead === seeds && dmgG < dmgB * 0.5,
    got: `gate and keep stood ${held}/${seeds}, ram killed ${ramDead}/${seeds}, ring and keep damage ${(dmgG / seeds).toFixed(0)} guarded vs ${(dmgB / seeds).toFixed(0)} unguarded (keep fell ${keepLostB}/${seeds} unguarded)`,
  }];
}

/** G: a fresh valley; a sword squad sent at the nearest camp next to your land clears it. */
function scenarioG(seeds: number): Row[] {
  let cleared = 0;
  let claimable = 0;
  let secs = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const s = createState(seed);
    s.nextRaid = 1e6;
    const v = valleyFor(seed);
    const [kx, kz] = keepCentre(s);
    // The nearest held camp in a region next to the start land (6c: the home region and the start pair).
    const start = [0, ...v.start];
    const cands = v.regions.filter((r) => s.regions[r.id]!.camp === 'held' && start.some((h) => v.regions[h]!.neighbours.includes(r.id)));
    cands.sort((a, b) => ((a.hx - kx / TILE) ** 2 + (a.hy - kz / TILE) ** 2) - ((b.hx - kx / TILE) ** 2 + (b.hy - kz / TILE) ** 2));
    const r = cands[0]!;
    const q = squadOut(s, 'knight', 12, kx, kz + 10, 0, 1);
    step(s, [{ t: 'order', squad: q.id, order: 'camp', target: r.id, x: (r.hx + 0.5) * TILE, z: (r.hy + 0.5) * TILE }]);
    const t0 = s.tick;
    for (let i = 0; i < 300 * TICK_HZ && s.regions[r.id]!.camp === 'held'; i++) step(s);
    if (s.regions[r.id]!.camp === 'cleared') {
      cleared++;
      secs += (s.tick - t0) / TICK_HZ;
    }
    if (claimProblem(s, r.id) === null) claimable++;
  }
  return [{
    name: 'G clear a camp',
    expect: 'the squad marches out and clears the camp; the region can then take an outpost',
    pass: cleared === seeds && claimable === seeds,
    got: `cleared ${cleared}/${seeds} (avg ${(secs / Math.max(1, cleared)).toFixed(0)} s), claimable ${claimable}/${seeds}`,
  }];
}

/** H: a barracks raises 10 spears from villagers, paying a weapon each, and stops at the reserve. */
function scenarioH(seeds: number): Row[] {
  let full = 0;
  let paid = 0;
  let reserveKept = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const s = field(seed);
    s.weapons = 30;
    s.veg = 400;
    const b = addBuilding(s, 'barracks', 60, 70, true);
    // More villagers than the squad needs.
    while (s.units.filter((u) => u.kind === 'villager').length < 16) addVillager(s);
    step(s, [{ t: 'recruit', barracks: b.id, type: 'pike', size: 10 }]);
    runFor(s, 60);
    const q = s.squads[0]!;
    const n = menOf(s, q).length;
    if (n === 10) full++;
    if (s.weapons === 20) paid++;
    // A second squad would eat into the reserve: it must stop there.
    step(s, [{ t: 'recruit', barracks: b.id, type: 'pike', size: 20 }]);
    runFor(s, 120);
    if (s.units.filter((u) => u.kind === 'villager').length >= s.reserve) reserveKept++;
  }
  return [{
    name: 'H recruit',
    expect: '10 spears raised, 10 weapons paid, villagers never below the reserve',
    pass: full === seeds && paid === seeds && reserveKept === seeds,
    got: `full squad ${full}/${seeds}, kit paid ${paid}/${seeds}, reserve kept ${reserveKept}/${seeds}`,
  }];
}

/** J (7j): 10 archers man the closed ring's north wall: in stone (with a stone tower) they stand up on the walk; behind the palisade, on the ground. */
function scenarioJ(seeds: number): Row[] {
  const got = { stone: { killed: 0, lost: 0, dmg: 0, up: 0, n: 0 }, palisade: { killed: 0, lost: 0, dmg: 0, up: 0, n: 0 } };
  for (let seed = 1; seed <= seeds; seed++) {
    for (const kind of ['palisade', 'stone'] as const) {
      const s = siegeTown('closed', seed);
      const o = OUTER_RING.closed;
      const [kx] = keepCentre(s);
      const mx = Math.floor(kx / TILE);
      if (kind === 'stone') {
        for (const b of s.buildings) if (b.kind === 'wall' && b.y === o.min) toStone(b, true);
        s.stone += 100;
        step(s, [{ t: 'build', kind: 'stairtower', x: mx, y: o.min }]);
        finishAll(s);
      }
      const wall0 = new Map(s.buildings.filter((b) => b.kind === 'wall' || b.kind === 'gate').map((b) => [b.id, b.hp]));
      const q = squadOut(s, 'archer', 10, kx, (o.min + 5) * TILE, 0, -1);
      step(s, [{ t: 'order', squad: q.id, order: 'walls', x: kx, z: o.min * TILE }]);
      runFor(s, 25);
      band(s, 12, kx, (o.min - 16) * TILE);
      const g = got[kind];
      runFor(s, 90, (st) => {
        if (st.tick % 15) return;
        for (const m of menOf(st, q)) {
          g.n++;
          if (onTop(m)) g.up++;
        }
      });
      for (const [id, hp0] of wall0) g.dmg += hp0 - (s.buildings.find((b) => b.id === id)?.hp ?? 0);
      g.killed += 12 - s.units.filter((u) => u.kind === 'raider').length;
      g.lost += q.lost;
    }
  }
  const st = got.stone;
  const pa = got.palisade;
  return [{
    name: 'J archers on a stone wall walk',
    expect: 'archers on the stone wall stand up on it (80%+ of the time), kill at least as many as behind the palisade, and lose nobody',
    pass: st.up / Math.max(1, st.n) > 0.8 && st.killed >= pa.killed && st.lost === 0,
    got: `up top ${((st.up / Math.max(1, st.n)) * 100).toFixed(0)}% (palisade ${((pa.up / Math.max(1, pa.n)) * 100).toFixed(0)}%), killed ${(st.killed / seeds).toFixed(1)} vs ${(pa.killed / seeds).toFixed(1)}, lost ${st.lost} vs ${pa.lost}, wall damage ${(st.dmg / seeds).toFixed(0)} vs ${(pa.dmg / seeds).toFixed(0)}`,
  }];
}

/** I (7j): two fire lookouts 20 m north of the keep and a band of 40; 6 archers up them (walls order) vs the same 6 holding on the ground between them. */
function scenarioI(seeds: number): Row[] {
  const got = { up: { killed: 0, lost: 0, upShare: 0, n: 0, keep: 0 }, ground: { killed: 0, lost: 0, upShare: 0, n: 0, keep: 0 } };
  for (let seed = 1; seed <= seeds; seed++) {
    for (const where of ['ground', 'up'] as const) {
      const s = field(seed);
      const [kx, kz] = keepCentre(s);
      const tx = Math.floor(kx / TILE);
      const ty = Math.floor(kz / TILE) - 10;
      s.wood += 200;
      step(s, [{ t: 'build', kind: 'tower', x: tx - 3, y: ty }, { t: 'build', kind: 'tower', x: tx + 3, y: ty }]);
      finishAll(s);
      const q = squadOut(s, 'archer', 6, kx, (ty + 3) * TILE, 0, -1);
      if (where === 'up') step(s, [{ t: 'order', squad: q.id, order: 'walls', x: kx, z: (ty + 0.5) * TILE }]);
      else step(s, [{ t: 'order', squad: q.id, order: 'hold', x: kx, z: (ty + 1.5) * TILE, fx: 0, fz: -1 }]);
      runFor(s, 25);
      const keep0 = keepOf(s)!.hp;
      band(s, 40, kx, (ty - 12) * TILE);
      const g = got[where];
      runFor(s, 90, (st) => {
        if (st.tick % 15) return;
        for (const m of menOf(st, q)) {
          g.n++;
          if (m.up) g.upShare++;
        }
      });
      g.killed += 40 - s.units.filter((u) => u.kind === 'raider').length;
      g.lost += q.lost;
      g.keep += keep0 - (keepOf(s)?.hp ?? 0);
    }
  }
  const u = got.up;
  const gr = got.ground;
  return [{
    name: 'I archers in towers',
    expect: 'archers go up the lookouts (all of them, 3 a tower), lose fewer than on the ground, and kill at least as many',
    pass: u.upShare / Math.max(1, u.n) > 0.9 && u.lost < gr.lost && u.killed >= gr.killed,
    got: `up top ${((u.upShare / Math.max(1, u.n)) * 100).toFixed(0)}%, killed ${(u.killed / seeds).toFixed(1)} vs ${(gr.killed / seeds).toFixed(1)} on the ground, archers lost ${u.lost} vs ${gr.lost}, keep damage ${(u.keep / seeds).toFixed(0)} vs ${(gr.keep / seeds).toFixed(0)}`,
  }];
}

/** K (7m): 10 archers and 8 swords on the closed ring's stone north wall with one stair tower, vs the archers alone, against a band of 24. */
function scenarioK(seeds: number): Row[] {
  const tally = (): { killed: number; lost: number; archersUp: number; na: number; swordsUp: number; ns: number; hits: number; dmg: number } => ({ killed: 0, lost: 0, archersUp: 0, na: 0, swordsUp: 0, ns: 0, hits: 0, dmg: 0 });
  const got = { alone: tally(), mixed: tally() };
  for (let seed = 1; seed <= seeds; seed++) {
    for (const who of ['alone', 'mixed'] as const) {
      const s = siegeTown('closed', seed);
      const o = OUTER_RING.closed;
      const [kx] = keepCentre(s);
      // Stone all round: beside a palisade the band would go for the logs, out of a sword's reach.
      for (const b of s.buildings) if (b.kind === 'wall') toStone(b, true);
      s.wood += 100;
      s.stone += 100;
      step(s, [{ t: 'build', kind: 'stairtower', x: Math.floor(kx / TILE), y: o.min }]);
      finishAll(s);
      const wall0 = new Map(s.buildings.map((b) => [b.id, b.hp]));
      const send = (q: Squad): void => step(s, [{ t: 'order', squad: q.id, order: 'walls', x: kx, z: o.min * TILE }]);
      // The swords go first, so the archers have to claim their posts from them.
      const w = who === 'mixed' ? squadOut(s, 'knight', 8, kx + 6, (o.min + 5) * TILE, 0, -1) : null;
      if (w) send(w);
      const a = squadOut(s, 'archer', 10, kx - 4, (o.min + 5) * TILE, 0, -1);
      send(a);
      runFor(s, 40);
      band(s, 24, kx, (o.min - 16) * TILE);
      const g = got[who];
      runFor(s, 90, (st) => {
        if (st.tick % 15) return;
        for (const m of menOf(st, a)) (g.na++, (g.archersUp += Number(onTop(m))));
        if (w) for (const m of menOf(st, w)) (g.ns++, (g.swordsUp += Number(onTop(m))), (g.hits += Number(m.attackCd > 0)));
      });
      for (const [id, hp0] of wall0) g.dmg += hp0 - (s.buildings.find((b) => b.id === id)?.hp ?? 0);
      g.killed += 24 - s.units.filter((u) => u.kind === 'raider').length;
      g.lost += a.lost + (w?.lost ?? 0);
    }
  }
  const m = got.mixed;
  const al = got.alone;
  const share = (a: number, b: number): string => `${((a / Math.max(1, b)) * 100).toFixed(0)}%`;
  return [{
    name: 'K archers and swords on one wall',
    expect: 'all archers up though the swords were sent first, half the swords or more in the gaps up there and striking, nobody lost, as many killed and no more damage than by the archers alone',
    pass: m.archersUp / Math.max(1, m.na) > 0.9 && m.swordsUp / Math.max(1, m.ns) >= 0.5 && m.hits > 0 && m.lost === 0 && m.killed >= al.killed && m.dmg <= al.dmg,
    got: `archers up ${share(m.archersUp, m.na)}, swords up ${share(m.swordsUp, m.ns)}, sword strokes seen ${m.hits}, killed ${(m.killed / seeds).toFixed(1)} vs ${(al.killed / seeds).toFixed(1)}, lost ${m.lost} vs ${al.lost}, damage ${(m.dmg / seeds).toFixed(0)} vs ${(al.dmg / seeds).toFixed(0)}`,
  }];
}

/** 7h: squad a against enemy squad b, 10 men each, 36 m apart, both charging (archers hold); men left on each side. */
export function duel(seed: number, a: SquadType, b: SquadType, barded = false): [number, number] {
  const s = field(seed);
  const [kx, kz] = keepCentre(s);
  const z = kz + 60;
  const qa = squadOut(s, a, 10, kx - 18, z, 1, 0);
  step(s, [{ t: 'squad', type: b, size: 10, x: kx + 18, z, fx: -1, fz: 0, side: 1 }]);
  const qb = s.squads[s.squads.length - 1]!;
  if (barded) {
    qa.barded = true;
    for (const u of menOf(s, qa)) u.hp = fullHp(s, qa);
  }
  const go = (q: Squad, x: number): Command[] => (q.type === 'archer' ? [] : [{ t: 'order', squad: q.id, order: 'attack', x, z }]);
  step(s, [...go(qa, kx + 18), ...go(qb, kx - 18)]);
  const broken = (q: Squad): boolean => q.state === 'broken' || !menOf(s, q).length;
  for (let i = 0; i < 90 * TICK_HZ && !broken(qa) && !broken(qb); i++) step(s);
  return [broken(qa) ? 0 : menOf(s, qa).length, broken(qb) ? 0 : menOf(s, qb).length];
}

function scenarioL(seeds: number): Row[] {
  return ([['pike', 'cavalry'], ['cavalry', 'archer'], ['knight', 'pike'], ['cavalry', 'knight']] as [SquadType, SquadType][]).map(([a, b]) => {
    const got = Array.from({ length: seeds }, (_, k) => duel(k + 1, a, b));
    const wins = got.filter(([x, y]) => x > 0 && y === 0).length;
    const open = b === 'knight'; // told, not judged
    return { name: `L ${a} against ${b}`, expect: open ? 'either way' : `${a} win every seed`, pass: open || wins === seeds, got: `won ${wins} of ${seeds}; left standing (of 10) ${got.map((g) => g.join(':')).join('  ')}` };
  });
}

/** 8c: an army at the main opening of a warlord's stronghold, sent in; how it went. */
export function storm(seed: number, lord: LordId | null, army: readonly (readonly [SquadType, number])[], grown = false): { lord: LordId; taken: boolean; lost: number; men: number; left: number; secs: number } {
  const s = createState(seed);
  s.nextRaid = 1e6;
  const h = holdsOf(valleyFor(seed)).find((o) => o.lord === lord) ?? holdsOf(valleyFor(seed))[seed % 3]!;
  if (grown) addHoldMen(s, h, HOLD.men[0], HOLD.men[1] - HOLD.men[0]);
  const g = h.gates[0]!;
  // 50 m out from the fire along the main way in, one behind the other.
  const qs = army.map(([type, n], i) => squadOut(s, type, n, (h.x + 0.5 + g.dx * (25 + i * 3)) * TILE, (h.y + 0.5 + g.dy * (25 + i * 3)) * TILE, -g.dx, -g.dy));
  step(s, qs.map((q) => ({ t: 'order' as const, squad: q.id, order: 'camp' as const, target: h.region, x: 0, z: 0 })));
  const men = army.reduce((a, [, n]) => a + n, 0);
  const t0 = s.tick;
  const mine = (): number => s.units.filter((u) => u.kind === 'soldier').length;
  for (let i = 0; i < 120 * TICK_HZ && s.regions[h.region]!.camp === 'held' && mine() > 0; i++) step(s);
  return { lord: h.lord, taken: s.regions[h.region]!.camp === 'cleared', lost: men - mine(), men, left: s.units.filter((u) => u.camp === h.region).length, secs: (s.tick - t0) / TICK_HZ };
}

function scenarioM(seeds: number): Row[] {
  const full = [['knight', 12], ['pike', 12], ['archer', 10], ['cavalry', 8]] as const;
  const runs = (army: readonly (readonly [SquadType, number])[], grown: boolean): ReturnType<typeof storm>[] => Array.from({ length: seeds }, (_, i) => storm(i + 1, null, army, grown));
  const say = (r: ReturnType<typeof storm>[]): string => `${r.filter((o) => o.taken).length}/${r.length} taken: ${r.map((o) => `${o.lord} ${o.taken ? 'yes' : `no (${o.left} left)`} lost ${o.lost}/${o.men} ${o.secs.toFixed(0)} s`).join('; ')}`;
  const a = runs(full, false);
  const b = runs(full, true);
  const c = runs([['knight', 12]], false);
  const won = (r: ReturnType<typeof storm>[]): number => r.filter((o) => o.taken).length / r.length;
  return [
    { name: `M a full army against ${HOLD.men[0]} men`, expect: 'takes it most times', pass: won(a) >= 0.8, got: say(a) },
    { name: `M a full army against ${HOLD.men[1]} men`, expect: 'takes it more often than not', pass: won(b) > 0.5, got: say(b) },
    { name: `M one squad against ${HOLD.men[0]} men`, expect: 'loses', pass: won(c) <= 0.34, got: say(c) },
  ];
}

/** 9v: a band of one kind of raider in its assault, in lines `gap` m apart round (x, z). `still`: they only stand there. */
export function roleBand(s: SimState, role: RaiderRole, n: number, x: number, z: number, gap = 1.6, still = false): Unit[] {
  const raid = newRaid(s, n);
  raid.tactics = true;
  raid.phase = 'assault';
  raid.gx = x;
  raid.gz = z;
  const cols = Math.ceil(Math.sqrt(n));
  return Array.from({ length: n }, (_, k) => {
    const u = addRaider(s, x + ((k % cols) - (cols - 1) / 2) * gap, z + (Math.floor(k / cols) - (cols - 1) / 2) * gap, RAIDERS[role].hp, raid.id, 'raider', role);
    if (still) u.ctrl = 'player';
    return u;
  });
}

export interface Fight { lost: number; killed: number; hurt: number }
/** 9v: one squad, given `order` (a tactic, or one of the plain orders), against a band 30 m off (or `far`); the men lost, the raiders killed and the hp the squad lost. */
export function tacticFight(seed: number, type: SquadType, n: number, order: Tactic | 'hold' | 'attack', role: RaiderRole, m: number, secs: number, o: { far?: number; gap?: number; still?: boolean } = {}): Fight {
  const s = field(seed);
  const [kx, kz] = keepCentre(s);
  const far = o.far ?? 30;
  const q = squadOut(s, type, n, kx, kz - 30, 0, -1);
  const foes = roleBand(s, role, m, kx + (seed % 3) - 1, kz - 30 - far, o.gap, o.still);
  const hp = (): number => menOf(s, q).reduce((a, u) => a + u.hp, 0);
  const hp0 = hp();
  step(s, [{ t: 'order', squad: q.id, order, x: kx, z: kz - 30 - far }]);
  for (let i = 0; i < secs * TICK_HZ && foes.some((u) => u.hp > 0) && menOf(s, q).length; i++) step(s);
  return { lost: n - menOf(s, q).length, killed: foes.filter((u) => u.hp <= 0).length, hurt: Math.round(hp0 - hp()) };
}
/** The same over seeds, summed. */
function over(seeds: number, f: (seed: number) => Fight): Fight {
  const all = Array.from({ length: seeds }, (_, k) => f(k + 1));
  return { lost: all.reduce((a, r) => a + r.lost, 0), killed: all.reduce((a, r) => a + r.killed, 0), hurt: all.reduce((a, r) => a + r.hurt, 0) };
}
const tell = (what: string, f: Fight, seeds: number): string => `${what}: lost ${(f.lost / seeds).toFixed(1)} men (${Math.round(f.hurt / seeds)} hp), killed ${(f.killed / seeds).toFixed(1)}`;

function scenarioN(seeds: number): Row[] {
  const run = (order: 'shields' | 'hold', role: RaiderRole): Fight => over(seeds, (k) => tacticFight(k, 'knight', 12, order, role, 12, 25, role === 'bow' ? { far: 22 } : {}));
  const [wall, easy] = [run('shields', 'bow'), run('hold', 'bow')];
  const [slow, free] = [run('shields', 'axe'), run('hold', 'axe')];
  return [
    { name: 'N shield wall under arrows', expect: 'loses less than half the hp', pass: wall.hurt < easy.hurt * 0.5, got: `${tell('shields', wall, seeds)}; ${tell('standing easy', easy, seeds)}` },
    { name: 'N shield wall against axes', expect: 'loses more hp than knights who stand easy, and kills no more', pass: slow.killed <= free.killed && slow.hurt > free.hurt, got: `${tell('shields', slow, seeds)}; ${tell('standing easy', free, seeds)}` },
  ];
}

function scenarioO(seeds: number): Row[] {
  const run = (order: 'volley' | 'hold', gap: number, far = 20): Fight => over(seeds, (k) => tacticFight(k, 'archer', 12, order, 'axe', 24, 8, { far, gap, still: true }));
  const [v, a] = [run('volley', 1.2), run('hold', 1.2)];
  const [vs, as] = [run('volley', 5), run('hold', 5)];
  const [vf, af] = [run('volley', 1.2, 27), run('hold', 1.2, 27)];
  return [
    { name: 'O volley at a crowd', expect: 'kills more than aimed arrows in 8 s', pass: v.killed > a.killed, got: `${tell('volley', v, seeds)}; ${tell('aimed', a, seeds)}` },
    { name: 'O volley at men spread out', expect: 'kills fewer than aimed arrows', pass: vs.killed < as.killed, got: `${tell('volley', vs, seeds)}; ${tell('aimed', as, seeds)}` },
    { name: 'O volley at 27 m', expect: 'reaches a crowd aimed arrows do not', pass: vf.killed > 0 && af.killed === 0, got: `${tell('volley', vf, seeds)}; ${tell('aimed', af, seeds)}` },
  ];
}

function scenarioP(seeds: number): Row[] {
  return (['knight', 'cavalry'] as const).map((type) => {
    const run = (order: 'charge' | 'attack'): Fight => over(seeds, (k) => tacticFight(k, type, 10, order, 'axe', 16, 40));
    const [c, a] = [run('charge'), run('attack')];
    return { name: `P ${type} charge`, expect: 'costs fewer hp than an attack and kills as many', pass: c.hurt < a.hurt && c.killed >= a.killed, got: `${tell('charge', c, seeds)}; ${tell('attack', a, seeds)}` };
  });
}

function scenarioQ(seeds: number): Row[] {
  const run = (order: 'brace' | 'hold', role: RaiderRole): Fight => over(seeds, (k) => tacticFight(k, 'pike', 12, order, role, 10, 30));
  const [told, own] = [run('brace', 'rider'), run('hold', 'rider')];
  const was = [BRACE.see, BRACE.near] as const;
  [BRACE.see, BRACE.near] = [0, 0]; // for this run only: they never brace by themselves
  const none = run('hold', 'rider');
  [BRACE.see, BRACE.near] = was;
  const [set, free] = [run('brace', 'axe'), run('hold', 'axe')];
  const said = `${tell('told', told, seeds)}; ${tell('by themselves', own, seeds)}; ${tell('not braced', none, seeds)}`;
  return [
    { name: 'Q braced against horsemen', expect: 'loses less and kills as many, told or by themselves', pass: told.hurt < none.hurt && own.hurt < none.hurt && told.killed >= none.killed && own.killed >= none.killed, got: said },
    { name: 'Q braced against axes', expect: 'worse than standing easy', pass: set.hurt > free.hurt, got: `${tell('braced', set, seeds)}; ${tell('standing easy', free, seeds)}` },
  ];
}

function determinism(): Row[] {
  const a = holdLine(3, true).hash;
  const b = holdLine(3, true).hash;
  return [{ name: 'Determinism', expect: 'the same run twice gives the same hash', pass: a === b, got: `${a} / ${b}` }];
}

const SCENARIOS: Record<string, (seeds: number) => Row[]> = { A: scenarioA, B: scenarioB, C: scenarioC, D: scenarioD, E: scenarioE, F: scenarioF, G: scenarioG, H: scenarioH, J: scenarioJ, I: scenarioI, K: scenarioK, L: scenarioL, M: scenarioM, N: scenarioN, O: scenarioO, P: scenarioP, Q: scenarioQ };

if (import.meta.main) {
  const args = process.argv.slice(2);
  const seeds = Number(args.find((a) => !a.startsWith('--')) ?? 6);
  const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
  console.log(`M7 squad check, ${seeds} seeds (soldiers: pike ${SOLDIER.pike.hp} hp, knight ${SOLDIER.knight.hp}, archer ${SOLDIER.archer.hp}, cavalry ${SOLDIER.cavalry.hp})`);
  const rows: Row[] = [];
  for (const [k, f] of Object.entries(SCENARIOS)) {
    if (only && !only.includes(k)) continue;
    const r = f(seeds);
    for (const row of r) console.log(`${row.pass ? 'PASS' : 'FAIL'}  ${row.name}: ${row.expect}\n      ${row.got}`);
    rows.push(...r);
  }
  if (!only) for (const row of determinism()) {
    console.log(`${row.pass ? 'PASS' : 'FAIL'}  ${row.name}: ${row.expect}\n      ${row.got}`);
    rows.push(row);
  }
  const bad = rows.filter((r) => !r.pass).length;
  console.log(bad ? `${bad} of ${rows.length} failed` : `All ${rows.length} as expected`);
  process.exitCode = bad ? 1 : 0;
}

export type { Command };
