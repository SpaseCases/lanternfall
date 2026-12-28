// The general (M4): a sim unit the player drives in first person. Sword or axe with a shield,
// or a bow; swings, blocks and stamina; raiders near him leave the wall and fight him.
// Taking and letting go of him are commands; the camera switch itself sends nothing.
// No trig here: facing arrives as a direction and arcs are cosines.

import { topOf } from './grand.ts';
import { chiefOf, shotTakes, struckBy } from './chiefs.ts';
import { BOW, CROSSBOW, CROWD, DT, DUEL, GENERAL, GRID, HORSEBACK, MELEE, HANDWORK, ONE_HANDED, RAIDER, RAIDER_MELEE, RAIDERS, SIEGE_NIGHT, STAGGER_SPEED, TILE, WALK } from './config.ts';
import { deckAt, deckOf, deckTile, edgeOf, engineTowerAt, heightOf, isFoot, isHigh, offGround, sameFloor, startClimb, strandedDrop, walksOf, walkTop } from './walks.ts';
import { hitsStone, laddersAt, SLOT_TILE } from './stairs.ts';
import { buildingById, landBlocked } from './field.ts';
import { distToBuilding, keepOf, tileIndex } from './grid.ts';
import { canHold, handsFull, torchLit } from './gear.ts';
import { carryLoad, dropLoad, handsAct, scareDeer, stowTool, useHands } from './handwork.ts';
import { killDeer, spook } from './wildlife.ts';
import { kindle, kindleAt } from './nightCamp.ts';
import { bringHorse, horseTakes, lanceAct, mendHorse, rideAct, rideBlow, stableHorse, useHorse } from './ride.ts';
import { aimByHand, engineInReach, handEngine, takeEngine } from './engines.ts';
import { stepOutAt, type StepOutPlace } from './stepOut.ts';
import { lordVsGeneral, pastGuard } from './duel.ts';
import { IDLE, moveBy, walkTo } from './units.ts';
import type { MeleeName } from './config.ts';
import type { General, GeneralInput, SimState, Unit, UnitInput } from './types.ts';
import { paceIn } from './weather.ts';

/** The general's unit id: 0, outside the counted ids, so taking him uses up no id and no random draw. */
export const GENERAL_ID = 0;

export const GEN_IDLE: GeneralInput = { mx: 0, mz: 0, fx: 0, fy: 0, fz: 0, click: false, hold: false, block: false, sprint: false, weapon: null, use: false, torch: false, held: false, nx: 0, nz: 0 };

/** His unit while he's alive in the field. */
export function generalUnit(s: SimState): Unit | null {
  if (s.general.unit < 0) return null;
  for (const u of s.units) if (u.id === s.general.unit) return u.hp > 0 ? u : null;
  return null;
}

/** The 'general' command: take him (if he's inside, he steps out of the keep's door, 30: or at the squad or gate asked for) or let him go. */
export function commandGeneral(s: SimState, on: boolean, place: StepOutPlace = {}): void {
  const g = s.general;
  let u = generalUnit(s);
  if (!on) {
    g.driven = false;
    g.blocking = false;
    g.draw = 0;
    g.couch = 0;
    g.engine = -1;
    stowTool(g);
    if (u) {
      dropLoad(s, u); // 9n
      u.ctrl = 'ai';
    }
    return;
  }
  if (!u) {
    if (g.captive) return;
    const keep = keepOf(s);
    if (!keep) return;
    const at = stepOutAt(s, place) ?? { x: (keep.x + 1.5) * TILE, z: (keep.y + 3.3) * TILE };
    u = spawnGeneral(s, at.x, at.z, 'player', GENERAL.hp);
    bringHorse(s, u); // 8b
  }
  u.ctrl = 'player';
  g.driven = true;
}

/** Puts him in the field at (x, z), on foot and unhurried. */
export function spawnGeneral(s: SimState, x: number, z: number, ctrl: 'player' | 'ai', hp: number): Unit {
  const g = s.general;
  const u: Unit = {
      id: GENERAL_ID, kind: 'general', ctrl, x, z, hp,
      ox: 0, oz: 0, attackCd: 0, job: -1, task: 'idle', timer: 0, carryRes: null, carry: 0,
      node: -1, plant: -1, prey: -1, dest: -1, home: -1, hunger: 0, role: '', engine: '', raid: -1, camp: -1, squad: -1, slot: -1, up: false, climb: 0, climbTo: -1, tw: -1, h: 0, post: -1,
  };
  s.units.push(u);
  g.unit = u.id;
  g.fx = 0;
  g.fy = 0;
  g.fz = 1;
  g.swing = -1;
  g.stagger = 0;
  g.draw = 0;
  g.engine = -1;
  g.kindle = 0; // 31
  g.burnt = false;
  g.stamina = GENERAL.stamina;
  return u;
}

/** Called when his unit is taken off the field. True: he fell (sim.ts has him carried off, capture.ts); false: he walked inside. */
export function generalGone(s: SimState, u: Unit): boolean {
  const g = s.general;
  const fell = g.unit === u.id;
  g.unit = -1;
  g.engine = -1;
  g.driven = false;
  g.swing = -1;
  g.blocking = false;
  g.draw = 0;
  g.stagger = 0;
  stowTool(g);
  dropLoad(s, u); // 9n
  stableHorse(s); // 8b
  return fell;
}

function spend(g: General, n: number): void {
  g.stamina = Math.max(0, g.stamina - n);
  g.rest = 0;
}

/** One tick of the general: the player's input while driven, otherwise the walk back into the keep. */
export function generalAct(s: SimState, u: Unit, input: GeneralInput | null): void {
  const g = s.general;
  if (++g.calm >= GENERAL.regenDelay && u.hp < GENERAL.hp) u.hp = Math.min(GENERAL.hp, u.hp + GENERAL.regen * DT);
  mendHorse(s, g.calm >= GENERAL.regenDelay); // 8b
  if (g.stagger > 0) g.stagger--;
  if (++g.rest >= GENERAL.restTicks) g.stamina = Math.min(GENERAL.stamina, g.stamina + GENERAL.staminaRegen * DT);

  if (!g.driven) {
    g.kindle = 0;
    g.swing = -1;
    g.blocking = false;
    g.draw = 0;
    const keep = keepOf(s);
    if (!keep) return;
    // 7j: up top, he climbs down first.
    if (offGround(u)) {
      const m = walkTop(s, u, -1, 0, 0);
      moveBy(s, u, m.mx * GENERAL.walk * DT, m.mz * GENERAL.walk * DT);
      return;
    }
    if (distToBuilding(keep, u.x, u.z) <= 0.6) {
      // Inside: off the field without a fall.
      g.unit = -1;
      u.hp = 0;
      return;
    }
    const m = walkTo(s, u, keep);
    const len = Math.sqrt(m.mx * m.mx + m.mz * m.mz);
    if (len > 1e-6) {
      g.fx = m.mx / len;
      g.fz = m.mz / len;
      g.fy = 0;
    }
    if (g.mounted) {
      rideAct(s, u, { ...GEN_IDLE, mx: m.mx, mz: m.mz }); // 8b: he rides home
      return;
    }
    moveBy(s, u, m.mx * GENERAL.walk * DT, m.mz * GENERAL.walk * DT);
    return;
  }

  const inp = input ?? GEN_IDLE;
  // Facing.
  const h2 = inp.fx * inp.fx + inp.fz * inp.fz;
  if (h2 > 1e-12) {
    const h = Math.sqrt(h2);
    const l = Math.sqrt(h2 + inp.fy * inp.fy);
    g.fx = inp.fx / h;
    g.fz = inp.fz / h;
    g.fy = inp.fy / l;
  }
  // 31: home again, he may go and burn another; at an engine E held is his torch to it.
  if (g.burnt) {
    const keep = keepOf(s);
    if (keep && distToBuilding(keep, u.x, u.z) <= SIEGE_NIGHT.home) g.burnt = false;
  }
  const mark = inp.held || inp.use ? kindleAt(s, u) : null;
  const kindling = kindle(s, mark, inp);
  // 8b: on or off the horse; the torch for the shield.
  // 9: at a ballista he only aims and looses it, until E again (or it's gone).
  if (g.engine >= 0 && (inp.use || !handEngine(s, g))) g.engine = -1;
  else if (inp.use && g.stagger === 0 && (!mark || g.mounted || handsFull(g))) {
    const e = engineInReach(s, u);
    if (e) {
      stowTool(g);
      takeEngine(s, u, e);
    } else if (!useHands(s, u)) useHorse(s, u); // 9n: a catch, a site, water; else the horse
  }
  if (g.engine >= 0) {
    aimByHand(s, u, g, inp.click || inp.hold);
    return;
  }
  if (inp.torch && !kindling && g.swing < 0 && !handsFull(g) && ONE_HANDED.has(g.weapon)) g.torch = !g.torch;
  // Weapon swap (not mid-swing), to one he has and can use here.
  if (inp.weapon && !kindling && (inp.weapon !== g.weapon || handsFull(g)) && g.swing < 0 && g.stagger === 0 && canHold(g, inp.weapon)) {
    stowTool(g);
    dropLoad(s, u); // 9n
    g.weapon = inp.weapon;
    g.draw = 0;
    g.couch = 0;
    g.blocking = false;
  }

  if (g.stagger > 0) {
    g.blocking = false;
    g.swing = -1;
    g.draw = 0;
    g.couch = 0;
    g.blow = -1;
    g.line = null;
  } else if (kindling) {
    g.blocking = false; // 31: his hands are at it
  } else if (handsFull(g)) {
    g.blocking = false;
    handsAct(s, u, inp); // 9n
  } else if (g.weapon === 'lance') {
    g.blocking = false;
    const cost = lanceAct(s, u, g, inp.hold || inp.click);
    if (cost) spend(g, cost);
  } else if (g.weapon === 'crossbow') {
    g.blocking = false;
    if (g.load > 0) g.load -= inp.sprint ? 0 : 1;
    else if (inp.click && g.stamina >= CROSSBOW.stamina) looseHeavy(s, u, g);
  } else if (g.weapon === 'bow') {
    g.blocking = false;
    if (inp.hold && (g.draw > 0 || g.stamina >= BOW.stamina)) g.draw = Math.min(BOW.fullDraw, g.draw + 1);
    else if (g.draw > 0) {
      if (g.draw >= BOW.minDraw) loose(s, u, g);
      g.draw = 0;
    }
  } else {
    const w = MELEE[g.weapon];
    if (g.swing >= 0) {
      g.swing++;
      if (g.swing === w.windup[g.combo]!) strike(s, u, g);
      if (inp.click && g.swing > w.windup[g.combo]!) g.queued = true;
      if (g.swing >= w.total[g.combo]!) {
        if ((g.queued || inp.hold) && g.stamina >= w.stamina && !inp.block) startSwing(s, g, 1 - g.combo);
        else {
          g.swing = -1;
          g.combo = 0;
        }
      }
    } else {
      g.blocking = inp.block && g.stamina > 0 && !torchLit(g);
      if (!g.blocking && (inp.click || inp.hold) && g.stamina >= w.stamina) startSwing(s, g, 0);
    }
  }

  // Moving.
  scareDeer(s, u, inp); // 9n
  if (g.mounted) {
    rideAct(s, u, inp); // 8b
    return;
  }
  let mx = inp.mx;
  let mz = inp.mz;
  const len = Math.sqrt(mx * mx + mz * mz);
  if (len > 1) {
    mx /= len;
    mz /= len;
  }
  const busy = kindling || g.blocking || g.draw > 0 || g.swing >= 0 || g.stagger > 0;
  let speed = busy ? (g.blocking || g.draw > 0 ? GENERAL.blockSpeed : GENERAL.busySpeed) : GENERAL.walk;
  if (g.weapon === 'crossbow' && g.load > 0) speed = Math.min(speed, CROSSBOW.pace);
  // 9n: a load slows him, and he can't run with it.
  if (g.deer >= 0) speed = Math.min(speed, HANDWORK.deer.pace);
  else if (g.logs > 0) speed = Math.min(speed, HANDWORK.logs.pace); // 20
  else if (g.fish > 0) speed = Math.min(speed, HANDWORK.fish.pace);
  if (!busy && inp.sprint && g.deer < 0 && g.fish === 0 && g.logs === 0 && len > 0.1 && g.stamina > 0) {
    speed = GENERAL.sprint;
    spend(g, GENERAL.sprintCost * DT);
  }
  // 7j: walking into a small tower's ladder from its foot climbs up; walking off its floor on the
  // keep's side climbs down. Every other edge up top is a parapet. 7m: a stair tower he just walks into.
  if (u.climbTo < 0 && len > 0.3 && g.deer < 0 && g.logs === 0) climbFor(s, u, mx / Math.max(len, 1e-6), mz / Math.max(len, 1e-6));
  speed *= paceIn(s); // 9h: heavy snow
  moveBy(s, u, mx * speed * DT, mz * speed * DT);
  carryLoad(s, u); // 9n
  // His body: step out of any raider standing in him.
  const r = GENERAL.radius + 0.3;
  if (offGround(u)) return;
  // 8b: and out of his own horse.
  const horse = g.horse?.out ? g.horse : null;
  if (horse) {
    const dx = u.x - horse.x;
    const dz = u.z - horse.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d < 0.9 && d > 1e-6) moveBy(s, u, (dx / d) * (0.9 - d), (dz / d) * (0.9 - d));
  }
  for (const o of s.units) {
    if (o.hp <= 0 || (o.kind !== 'raider' && o.kind !== 'ram')) continue;
    const rr = o.kind === 'ram' ? r + 0.6 : r;
    const dx = u.x - o.x;
    const dz = u.z - o.z;
    const d2 = dx * dx + dz * dz;
    if (d2 >= rr * rr || d2 < 1e-12) continue;
    const d = Math.sqrt(d2);
    moveBy(s, u, (dx / d) * (rr - d), (dz / d) * (rr - d));
  }
}

/** 9: is ground tile g the foot of one of the crew's ladders up the engine tower on tile h, straight in front of it? */
function engineFoot(s: SimState, h: number, g: number): boolean {
  const b = engineTowerAt(s, h);
  if (!b || Math.abs((h % GRID) - (g % GRID)) + Math.abs(Math.floor(h / GRID) - Math.floor(g / GRID)) !== 1) return false;
  return laddersAt(s, b.x, b.y).some((k) => tileIndex(b.x + SLOT_TILE[k]![0], b.y + SLOT_TILE[k]![1]) === g);
}

/** 7j: the general presses toward (dx, dz): start a climb if that's into a ladder from its foot, or off the floor onto one. */
function climbFor(s: SimState, u: Unit, dx: number, dz: number): void {
  if (u.climb < 0) return;
  if (offGround(u) && (u.up || u.h < 0.3)) {
    const drop = strandedDrop(s, u, dx, dz);
    if (drop >= 0) {
      startClimb(s, u, drop);
      return;
    }
  }
  if (u.tw >= 0) return;
  if (!u.up) {
    const here = tileIndex(Math.floor(u.x / TILE), Math.floor(u.z / TILE));
    const ahead = tileIndex(Math.floor((u.x + dx * 0.7) / TILE), Math.floor((u.z + dz * 0.7) / TILE));
    if (ahead !== here && isHigh(s, ahead) && (isFoot(s, ahead, here) || engineFoot(s, ahead, here))) startClimb(s, u, ahead);
    return;
  }
  // Up top: off the floor's edge, onto the tile beside his own the way he presses hardest.
  const h = deckTile(s, u.x, u.z, edgeOf(u));
  if (h < 0) return;
  const on = deckTile(s, u.x + dx * 0.45, u.z + dz * 0.45, edgeOf(u));
  if (on >= 0) {
    // 7m: between a wall's walk and a small stone tower's floor there's a ladder.
    if (on !== h && !engineTowerAt(s, on) && Math.abs(deckOf(s, on) - deckOf(s, h)) > 0.5) startClimb(s, u, on);
    return;
  }
  const foot = Math.abs(dx) >= Math.abs(dz) ? h + Math.sign(dx) : h + Math.sign(dz) * GRID;
  if (isFoot(s, h, foot) || engineFoot(s, h, foot)) startClimb(s, u, foot);
}

function startSwing(s: SimState, g: General, combo: number): void {
  const w = MELEE[g.weapon as MeleeName];
  g.swing = 0;
  g.combo = combo;
  g.queued = false;
  g.swingTick = s.tick;
  g.blocking = false;
  spend(g, w.stamina);
}

/** The strike tick: the nearest attackers within reach and inside the arc in front of him take the hit, as many as the weapon goes through. */
function strike(s: SimState, u: Unit, g: General): void {
  const w = MELEE[g.weapon as MeleeName];
  const met: { o: Unit; d: number }[] = [];
  // 7j: up top his blade doesn't reach the ground (8a: only who's up there with him).
  for (const o of s.units) {
    if (o.hp <= 0 || (o.kind !== 'raider' && o.kind !== 'ram') || !sameFloor(u, o)) continue;
    const dx = o.x - u.x;
    const dz = o.z - u.z;
    const reach = w.reach + (o.kind === 'ram' ? 0.7 : 0);
    const d2 = dx * dx + dz * dz;
    if (d2 > reach * reach) continue;
    const d = Math.sqrt(d2);
    if (d > 0.3 && dx * g.fx + dz * g.fz < w.cos * d) continue;
    met.push({ o, d });
  }
  met.sort((a, b) => a.d - b.d || a.o.id - b.o.id);
  for (const { o } of met.slice(0, w.men)) hurt(s, o, Math.round(w.damage * rideBlow(g) * pastGuard(s, o)), w.stagger);
}

/** Damage from the general to a raider or ram; a raider that lives staggers. */
export function hurt(s: SimState, o: Unit, dmg: number, stagger: number): void {
  const g = s.general;
  struckBy(s, o); // 33
  const lord = o.kind === 'raider' ? chiefOf(s, o) : undefined;
  const reels = !lord || (stagger >= RAIDER_MELEE.heavy && o.timer === 0 && pastGuard(s, o) === 1); // 34: only with his guard down, and not again while he reels
  o.hp -= lord && s.tick < lord.open ? dmg * DUEL.bare : dmg; // 34
  g.hitTick = s.tick;
  if (o.hp <= 0) g.kills++;
  else if (o.kind === 'raider' && !(o.timer > 0 && o.timer <= RAIDER_MELEE.committed && stagger < RAIDER_MELEE.heavy) && reels) o.timer = -stagger; // 9: a sword doesn't stop a blow already coming down
}

/** His eyes, bow and crossbow over the ground he stands or rides on (m). */
export const eyeOf = (g: General): number => (g.mounted ? HORSEBACK.eye : GENERAL.eye);

/** 8b: the crossbow's bolt; then it has to be loaded again. */
function looseHeavy(s: SimState, u: Unit, g: General): void {
  const cp = Math.sqrt(Math.max(0, 1 - g.fy * g.fy)) * CROSSBOW.speed;
  s.bolts.push({ id: s.nextId++, x: u.x + g.fx * 0.3, y: eyeOf(g) + heightOf(s, u), z: u.z + g.fz * 0.3, vx: g.fx * cp, vy: g.fy * CROSSBOW.speed, vz: g.fz * cp, damage: CROSSBOW.damage, ttl: BOW.ttlTicks, heavy: true });
  spend(g, CROSSBOW.stamina);
  g.load = CROSSBOW.reload;
  g.swingTick = s.tick;
}

function loose(s: SimState, u: Unit, g: General): void {
  const k = Math.min(1, (g.draw - BOW.minDraw) / (BOW.fullDraw - BOW.minDraw));
  const speed = BOW.speed0 + (BOW.speed1 - BOW.speed0) * k;
  const cp = Math.sqrt(Math.max(0, 1 - g.fy * g.fy));
  s.bolts.push({
    id: s.nextId++,
    x: u.x + g.fx * 0.3,
    y: eyeOf(g) + heightOf(s, u),
    z: u.z + g.fz * 0.3,
    vx: g.fx * cp * speed,
    vy: g.fy * speed,
    vz: g.fz * cp * speed,
    damage: Math.round(BOW.damage0 + (BOW.damage1 - BOW.damage0) * k),
    ttl: BOW.ttlTicks,
    heavy: false,
  });
  spend(g, BOW.stamina);
  g.swingTick = s.tick;
}

/** The general's arrows: gravity, three sub-steps a tick; they stop in buildings, the ground or a body. */
export function stepBolts(s: SimState): void {
  if (s.bolts.length === 0) return;
  const SUB = 3;
  const h = DT / SUB;
  const span = GRID * TILE;
  const keep: typeof s.bolts = [];
  for (const b of s.bolts) {
    if (--b.ttl <= 0) continue;
    let alive = true;
    for (let k = 0; k < SUB && alive; k++) {
      const [x0, y0, z0] = [b.x, b.y, b.z];
      b.vy -= BOW.gravity * h;
      b.x += b.vx * h;
      b.y += b.vy * h;
      b.z += b.vz * h;
      if (b.y <= 0 || b.x < 0 || b.z < 0 || b.x >= span || b.z >= span) {
        alive = false;
        break;
      }
      const id = s.grid[tileIndex(Math.floor(b.x / TILE), Math.floor(b.z / TILE))]!;
      if (id) {
        const bd = buildingById(s, id);
        // 7m: a stair tower stops them where its stone is, so he can shoot out of its openings.
        const tower = bd?.kind === 'stairtower' ? walksOf(s).nodes.get(tileIndex(bd.x, bd.y))?.tower : null;
        if (tower) {
          if (hitsStone(tower.b, tower.plan, x0, y0, z0, b.x, b.y, b.z)) {
            alive = false;
            break;
          }
        } else {
        // 7j: over a floor up top only its parapet stops an arrow (he shoots from up there).
        const deck = bd ? deckAt(s, bd.x, bd.y) : -1;
        if (bd && b.y < (deck >= 0 ? deck + WALK.parapet : topOf(bd))) {
          alive = false;
          break;
        }
        }
      }
      for (const o of s.units) {
        if (o.hp <= 0 || (o.kind !== 'raider' && o.kind !== 'ram')) continue;
        const r = o.kind === 'ram' ? 1.0 : 0.45;
        const dx = o.x - b.x;
        const dz = o.z - b.z;
        const foot = offGround(o) ? heightOf(s, o) : 0; // 8a: a raider on the wall or a ladder
        if (dx * dx + dz * dz > r * r || b.y < foot - 0.1 || b.y > foot + (o.kind === 'ram' ? 1.4 : 1.9)) continue;
        hurt(s, o, b.damage * shotTakes(s, o), b.heavy ? CROSSBOW.stagger : BOW.stagger);
        alive = false;
        break;
      }
      if (!alive) break;
      // 9n: a deer.
      for (const d of s.deer) {
        if (d.down > 0 || (d.x - b.x) ** 2 + (d.z - b.z) ** 2 > HANDWORK.deer.hit ** 2 || b.y > HANDWORK.deer.tall) continue;
        const u = generalUnit(s);
        d.his = true;
        killDeer(s, d, u?.x ?? b.x, u?.z ?? b.z);
        s.general.hitTick = s.tick;
        alive = false;
        break;
      }
    }
    if (alive) keep.push(b);
    else spook(s, b.x, b.z, HANDWORK.spook.land); // 9n: one that lands near a herd sets it running
  }
  s.bolts = keep;
}

/** Nothing built between two units (sampled every metre), nor (8c) water, rock or stakes. */
export function clearLine(s: SimState, a: Unit, b: Unit): boolean {
  const land = landBlocked(s);
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const n = Math.ceil(Math.sqrt(dx * dx + dz * dz));
  for (let i = 1; i < n; i++) {
    const x = a.x + (dx * i) / n;
    const z = a.z + (dz * i) / n;
    const t = tileIndex(Math.floor(x / TILE), Math.floor(z / TILE));
    if (s.grid[t] || land[t]) return false;
  }
  return true;
}

/**
 * A raider near the general fights him instead of following the field: it closes in, winds up
 * (a visible tell), then strikes. Staggered raiders slide back. Returns null when the raider
 * should go on with its usual brain.
 */
export function raiderVsGeneral(s: SimState, r: Unit, gu: Unit, px: number, pz: number): UnitInput | null {
  if (r.timer < 0) {
    r.timer++;
    const dx = r.x - gu.x;
    const dz = r.z - gu.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    // 34: thrown from his horse, he lands a step off and lies there.
    const lies = chiefOf(s, r)?.blow === '' && r.timer > 10 - DUEL.down;
    if (d > 1e-6 && !lies) moveBy(s, r, (dx / d) * STAGGER_SPEED * DT, (dz / d) * STAGGER_SPEED * DT);
    return IDLE;
  }
  // 7j: a raider's sword can't reach him up top (8a: but one who's up there too).
  if (!sameFloor(r, gu)) {
    r.timer = 0;
    return null;
  }
  const lord = chiefOf(s, r);
  if (lord) return lordVsGeneral(s, r, lord, gu, px, pz); // 34
  const dx = gu.x - r.x;
  const dz = gu.z - r.z;
  // 8b: measured from the horse's flank when he's mounted.
  const d = Math.max(0, Math.sqrt(dx * dx + dz * dz) - (s.general.mounted ? HORSEBACK.body : 0));
  if (r.timer > 0) {
    if (--r.timer === 0) {
      if (d <= RAIDER_MELEE.reach) hitGeneral(s, r, gu, d);
      r.attackCd = RAIDER_MELEE.cooldown;
    } else if (!r.up && d > RAIDER_MELEE.standOff) moveBy(s, r, (dx / d) * RAIDER_MELEE.rush * DT, (dz / d) * RAIDER_MELEE.rush * DT); // 9: he steps into it: backing off a pace doesn't save you
    return IDLE;
  }
  if (d > (r.role === 'sling' || r.role === 'bow' || r.role === 'firebow' ? RAIDERS.torch.aggro : RAIDER_MELEE.aggro) || (!r.up && !clearLine(s, r, gu))) return null;
  if (d <= RAIDER_MELEE.reach && r.attackCd === 0) {
    r.timer = RAIDER_MELEE.windup;
    return IDLE;
  }
  const w = CROWD.push;
  if (d <= RAIDER_MELEE.standOff || d < 1e-6) return { mx: px * w, mz: pz * w, attack: -1 };
  // 9: on open ground they rush him: applyInput walks them at their own pace, and this adds the rest.
  const more = Math.max(0, RAIDER_MELEE.rush - RAIDER.speed) * DT;
  if (!r.up && r.role !== 'rider' && d > RAIDER_MELEE.reach) moveBy(s, r, (dx / d) * more, (dz / d) * more);
  return { mx: dx / d + px * w, mz: dz / d + pz * w, attack: -1 };
}

/** 8: a raider's stone or arrow, flying along (dx, dz), reaches the general: his shield stops it from the front. */
export function shotAtGeneral(s: SimState, gu: Unit, dmg: number, dx: number, dz: number): void {
  const g = s.general;
  if (dmg <= 0) return;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (g.blocking && g.stamina >= GENERAL.blockCost / 2 && -(dx * g.fx + dz * g.fz) >= GENERAL.blockCos * d) {
    spend(g, GENERAL.blockCost / 2);
    g.blockTick = s.tick;
    return;
  }
  gu.hp -= horseTakes(s, gu, dmg);
  g.hurtTick = s.tick;
  g.calm = 0;
}

/** A raider's blow lands on the general: blocked from the front while he has the stamina. */
export function hitGeneral(s: SimState, r: Unit, gu: Unit, d: number, lord?: { hits: number; heavy: boolean; burns: number }): void {
  const g = s.general;
  let dmg: number = (lord ? RAIDERS.axe.damage * lord.hits : RAIDERS[r.role || 'axe'].damage) * RAIDER_MELEE.hard;
  const front = d < 1e-6 || (r.x - gu.x) * g.fx + (r.z - gu.z) * g.fz >= GENERAL.blockCos * d;
  if (g.blocking && front) {
    const cost = GENERAL.blockCost * (lord ? DUEL.tires : 1);
    if (g.stamina >= cost && !lord?.heavy) {
      spend(g, cost);
      g.blockTick = s.tick;
      if (!lord) r.timer = -6; // the blow glances off: the raider reels back a step (34: a warlord doesn't)
      else if (lord.burns) gu.hp -= horseTakes(s, gu, dmg * lord.burns); // the Torchman's fire comes over the rim
      return;
    }
    // Guard broken: no stamina to take it, or (34) a warlord's heavy blow.
    spend(g, g.stamina);
    g.stagger = GENERAL.guardBreakTicks;
    g.blocking = false;
    dmg = dmg / 2;
  }
  gu.hp -= horseTakes(s, gu, dmg);
  g.hurtTick = s.tick;
  g.calm = 0;
}
