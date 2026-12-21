// The general (M4): a sim unit the player drives in first person. Sword or axe with a shield,
// or a bow; swings, blocks and stamina; raiders near him leave the wall and fight him.
// Taking and letting go of him are commands; the camera switch itself sends nothing.
// No trig here: facing arrives as a direction and arcs are cosines.

import { ARROW_STOP_HEIGHT, BOW, CROWD, DT, GENERAL, GRID, MELEE, RAIDER_MELEE, STAGGER_SPEED, TILE, WALK } from './config.ts';
import { deckAt, deckTile, deckUnder, heightOf, isFoot, isHigh, offGround, startClimb, wayDown } from './walks.ts';
import { buildingById } from './field.ts';
import { distToBuilding, keepOf, tileIndex } from './grid.ts';
import { emit } from './state.ts';
import { IDLE, moveBy, walkTo } from './units.ts';
import type { General, GeneralInput, SimState, Unit, UnitInput } from './types.ts';

/** The general's unit id: 0, outside the counted ids, so taking him uses up no id and no random draw. */
export const GENERAL_ID = 0;

export const GEN_IDLE: GeneralInput = { mx: 0, mz: 0, fx: 0, fy: 0, fz: 0, click: false, hold: false, block: false, sprint: false, weapon: null };

/** His unit while he's alive in the field. */
export function generalUnit(s: SimState): Unit | null {
  if (s.general.unit < 0) return null;
  for (const u of s.units) if (u.id === s.general.unit) return u.hp > 0 ? u : null;
  return null;
}

/** The 'general' command: take him (he steps out of the keep's door if he's inside) or let him go. */
export function commandGeneral(s: SimState, on: boolean): void {
  const g = s.general;
  let u = generalUnit(s);
  if (!on) {
    g.driven = false;
    g.blocking = false;
    g.draw = 0;
    if (u) u.ctrl = 'ai';
    return;
  }
  if (!u) {
    if (g.respawn > 0) return;
    const keep = keepOf(s);
    if (!keep) return;
    u = {
      id: GENERAL_ID, kind: 'general', ctrl: 'player', x: (keep.x + 1.5) * TILE, z: (keep.y + 3.3) * TILE, hp: GENERAL.hp,
      ox: 0, oz: 0, attackCd: 0, job: -1, task: 'idle', timer: 0, carryRes: null, carry: 0,
      node: -1, plant: -1, dest: -1, home: -1, hunger: 0, raid: -1, camp: -1, squad: -1, slot: -1, up: false, climb: 0, climbTo: -1,
    };
    s.units.push(u);
    g.unit = u.id;
    g.fx = 0;
    g.fy = 0;
    g.fz = 1;
    g.swing = -1;
    g.stagger = 0;
    g.draw = 0;
    g.stamina = GENERAL.stamina;
  }
  u.ctrl = 'player';
  g.driven = true;
}

/** Once a tick, before the units act. */
export function tickGeneral(s: SimState): void {
  if (s.general.respawn > 0) s.general.respawn--;
}

/** Called when his unit is taken off the field: fallen (wait in the keep) or walked inside. */
export function generalGone(s: SimState, u: Unit): void {
  const g = s.general;
  if (g.unit === u.id) {
    g.respawn = GENERAL.respawnTicks;
    emit(s, 'generalFell', `The general has fallen. He can ride out again in ${Math.round(GENERAL.respawnTicks * DT)} s.`);
  }
  g.unit = -1;
  g.driven = false;
  g.swing = -1;
  g.blocking = false;
  g.draw = 0;
  g.stagger = 0;
}

function spend(g: General, n: number): void {
  g.stamina = Math.max(0, g.stamina - n);
  g.rest = 0;
}

/** One tick of the general: the player's input while driven, otherwise the walk back into the keep. */
export function generalAct(s: SimState, u: Unit, input: GeneralInput | null): void {
  const g = s.general;
  if (++g.calm >= GENERAL.regenDelay && u.hp < GENERAL.hp) u.hp = Math.min(GENERAL.hp, u.hp + GENERAL.regen * DT);
  if (g.stagger > 0) g.stagger--;
  if (++g.rest >= GENERAL.restTicks) g.stamina = Math.min(GENERAL.stamina, g.stamina + GENERAL.staminaRegen * DT);

  if (!g.driven) {
    g.swing = -1;
    g.blocking = false;
    g.draw = 0;
    const keep = keepOf(s);
    if (!keep) return;
    // 7j: up top, he climbs down first.
    if (u.climbTo >= 0) return;
    if (u.up) {
      const way = wayDown(s, deckTile(s, u.x, u.z));
      if (!way) return;
      if (way.foot >= 0) startClimb(s, u, way.foot);
      else {
        const tx = ((way.next % GRID) + 0.5) * TILE - u.x;
        const tz = (Math.floor(way.next / GRID) + 0.5) * TILE - u.z;
        const d = Math.sqrt(tx * tx + tz * tz) || 1;
        moveBy(s, u, (tx / d) * GENERAL.walk * DT, (tz / d) * GENERAL.walk * DT);
      }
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
  // Weapon swap (not mid-swing).
  if (inp.weapon && inp.weapon !== g.weapon && g.swing < 0 && g.stagger === 0) {
    g.weapon = inp.weapon;
    g.draw = 0;
    g.blocking = false;
  }

  if (g.stagger > 0) {
    g.blocking = false;
    g.swing = -1;
    g.draw = 0;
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
      g.blocking = inp.block && g.stamina > 0;
      if (!g.blocking && (inp.click || inp.hold) && g.stamina >= w.stamina) startSwing(s, g, 0);
    }
  }

  // Moving.
  let mx = inp.mx;
  let mz = inp.mz;
  const len = Math.sqrt(mx * mx + mz * mz);
  if (len > 1) {
    mx /= len;
    mz /= len;
  }
  const busy = g.blocking || g.draw > 0 || g.swing >= 0 || g.stagger > 0;
  let speed = busy ? (g.blocking || g.draw > 0 ? GENERAL.blockSpeed : GENERAL.busySpeed) : GENERAL.walk;
  if (!busy && inp.sprint && len > 0.1 && g.stamina > 0) {
    speed = GENERAL.sprint;
    spend(g, GENERAL.sprintCost * DT);
  }
  // 7j: walking into a tower's ladder or a stone wall's steps from its foot climbs up; walking off
  // the keep's side of the floor up top climbs down. Every other edge up top is a parapet.
  if (u.climbTo < 0 && len > 0.3) climbFor(s, u, mx / Math.max(len, 1e-6), mz / Math.max(len, 1e-6));
  moveBy(s, u, mx * speed * DT, mz * speed * DT);
  // His body: step out of any raider standing in him.
  const r = GENERAL.radius + 0.3;
  if (offGround(u)) return;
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

/** 7j: the general presses toward (dx, dz): start a climb if that's into a ladder from its foot, or off the floor onto one. */
function climbFor(s: SimState, u: Unit, dx: number, dz: number): void {
  if (u.climb < 0) return;
  if (!u.up) {
    const here = tileIndex(Math.floor(u.x / TILE), Math.floor(u.z / TILE));
    const ahead = tileIndex(Math.floor((u.x + dx * 0.7) / TILE), Math.floor((u.z + dz * 0.7) / TILE));
    if (ahead !== here && isHigh(s, ahead) && isFoot(s, ahead, here)) startClimb(s, u, ahead);
    return;
  }
  // Up top: off the floor's edge, onto the tile beside his own the way he presses hardest.
  if (deckUnder(s, u.x + dx * 0.45, u.z + dz * 0.45) >= 0) return;
  const h = deckTile(s, u.x, u.z);
  if (h < 0) return;
  const foot = Math.abs(dx) >= Math.abs(dz) ? h + Math.sign(dx) : h + Math.sign(dz) * GRID;
  if (isFoot(s, h, foot)) startClimb(s, u, foot);
}

function startSwing(s: SimState, g: General, combo: number): void {
  const w = MELEE[g.weapon as 'sword' | 'axe'];
  g.swing = 0;
  g.combo = combo;
  g.queued = false;
  g.swingTick = s.tick;
  g.blocking = false;
  spend(g, w.stamina);
}

/** The strike tick: every attacker within reach and inside the arc in front of him takes the hit. */
function strike(s: SimState, u: Unit, g: General): void {
  const w = MELEE[g.weapon as 'sword' | 'axe'];
  // 7j: up top his blade doesn't reach the ground.
  if (offGround(u)) return;
  for (const o of s.units) {
    if (o.hp <= 0 || (o.kind !== 'raider' && o.kind !== 'ram')) continue;
    const dx = o.x - u.x;
    const dz = o.z - u.z;
    const reach = w.reach + (o.kind === 'ram' ? 0.7 : 0);
    const d2 = dx * dx + dz * dz;
    if (d2 > reach * reach) continue;
    const d = Math.sqrt(d2);
    if (d > 0.3 && dx * g.fx + dz * g.fz < w.cos * d) continue;
    hurt(s, o, w.damage, w.stagger);
  }
}

/** Damage from the general to a raider or ram; a raider that lives staggers. */
function hurt(s: SimState, o: Unit, dmg: number, stagger: number): void {
  const g = s.general;
  o.hp -= dmg;
  g.hitTick = s.tick;
  if (o.hp <= 0) g.kills++;
  else if (o.kind === 'raider') o.timer = -stagger;
}

function loose(s: SimState, u: Unit, g: General): void {
  const k = Math.min(1, (g.draw - BOW.minDraw) / (BOW.fullDraw - BOW.minDraw));
  const speed = BOW.speed0 + (BOW.speed1 - BOW.speed0) * k;
  const cp = Math.sqrt(Math.max(0, 1 - g.fy * g.fy));
  s.bolts.push({
    id: s.nextId++,
    x: u.x + g.fx * 0.3,
    y: GENERAL.eye + heightOf(s, u),
    z: u.z + g.fz * 0.3,
    vx: g.fx * cp * speed,
    vy: g.fy * speed,
    vz: g.fz * cp * speed,
    damage: Math.round(BOW.damage0 + (BOW.damage1 - BOW.damage0) * k),
    ttl: BOW.ttlTicks,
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
        // 7j: over a floor up top only its parapet stops an arrow (he shoots from up there).
        const deck = bd ? deckAt(s, bd.x, bd.y) : -1;
        if (bd && b.y < (deck >= 0 ? deck + WALK.parapet : ARROW_STOP_HEIGHT[bd.kind])) {
          alive = false;
          break;
        }
      }
      for (const o of s.units) {
        if (o.hp <= 0 || (o.kind !== 'raider' && o.kind !== 'ram')) continue;
        const r = o.kind === 'ram' ? 1.0 : 0.45;
        const dx = o.x - b.x;
        const dz = o.z - b.z;
        if (dx * dx + dz * dz > r * r || b.y > (o.kind === 'ram' ? 1.4 : 1.9)) continue;
        hurt(s, o, b.damage, BOW.stagger);
        alive = false;
        break;
      }
    }
    if (alive) keep.push(b);
  }
  s.bolts = keep;
}

/** Nothing built between two units (sampled every metre). */
function clearLine(s: SimState, a: Unit, b: Unit): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const n = Math.ceil(Math.sqrt(dx * dx + dz * dz));
  for (let i = 1; i < n; i++) {
    const x = a.x + (dx * i) / n;
    const z = a.z + (dz * i) / n;
    if (s.grid[tileIndex(Math.floor(x / TILE), Math.floor(z / TILE))]) return false;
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
    if (d > 1e-6) moveBy(s, r, (dx / d) * STAGGER_SPEED * DT, (dz / d) * STAGGER_SPEED * DT);
    return IDLE;
  }
  // 7j: a raider's sword can't reach him up top.
  if (offGround(gu)) {
    r.timer = 0;
    return null;
  }
  const dx = gu.x - r.x;
  const dz = gu.z - r.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (r.timer > 0) {
    if (--r.timer === 0) {
      if (d <= RAIDER_MELEE.reach) hitGeneral(s, r, gu, d);
      r.attackCd = RAIDER_MELEE.cooldown;
    }
    return IDLE;
  }
  if (d > RAIDER_MELEE.aggro || !clearLine(s, r, gu)) return null;
  if (d <= RAIDER_MELEE.reach && r.attackCd === 0) {
    r.timer = RAIDER_MELEE.windup;
    return IDLE;
  }
  const w = CROWD.push;
  if (d <= RAIDER_MELEE.standOff || d < 1e-6) return { mx: px * w, mz: pz * w, attack: -1 };
  return { mx: dx / d + px * w, mz: dz / d + pz * w, attack: -1 };
}

/** A raider's blow lands on the general: blocked from the front while he has the stamina. */
function hitGeneral(s: SimState, r: Unit, gu: Unit, d: number): void {
  const g = s.general;
  let dmg = RAIDER_MELEE.damage;
  const front = d < 1e-6 || (r.x - gu.x) * g.fx + (r.z - gu.z) * g.fz >= GENERAL.blockCos * d;
  if (g.blocking && front) {
    if (g.stamina >= GENERAL.blockCost) {
      spend(g, GENERAL.blockCost);
      g.blockTick = s.tick;
      r.timer = -6; // the blow glances off: the raider reels back a step
      return;
    }
    // Guard broken: no stamina to take it.
    spend(g, g.stamina);
    g.stagger = GENERAL.guardBreakTicks;
    g.blocking = false;
    dmg = dmg / 2;
  }
  gu.hp -= dmg;
  g.hurtTick = s.tick;
  g.calm = 0;
}
