// M7: the army. Barracks turn villagers into soldiers, soldiers stand in squads, squads take
// orders (move, hold, attack, man the walls, guard a gate, clear a camp) and fight with simple
// tactics (the owner's ask): ranks with spacing, a front line whose gaps close from behind,
// archers that keep out of melee and stand behind a friendly line, attacks that swing round to
// a band's side when another squad already holds its front, and squads that break and fall back
// to the keep when they've lost half their men, then rally.
//
// A squad is a banner (ax, az) walking toward a goal; each man has a slot round the banner.
// stepArmy runs once a tick before the units act (squad state, training, banners); soldierBrain
// is each soldier's input, raiderVsSoldier a raider's. Hits land at once (no wind-up); archers
// loose homing arrows like the towers'. No trig: facings are directions. 9v: the player's tactics
// (shield wall, brace, volley, charge) are in tactics.ts.

import { BUILDINGS, CALL, CAMP, CAVALRY, CHARGE, CROWD, DT, GRID, GUARD, RAIDER_MELEE, RAIDER_VS_SOLDIER, RAIDERS, SIEGE, SOLDIER, SHIELDS, SQUAD, STEEL, TICK_HZ, TILE, TOWER, VILLAGER, VS, WALK, type Resource, type SquadType } from './config.ts';
import { isNight } from './clock.ts';
import { removeVillager } from './economy.ts';
import { landBlocked, nextAt, tileField } from './field.ts';
import { distToBuilding, findBuilding, keepOf, tileIndex, tileOfMetres } from './grid.ts';
import { GOOD_WORD } from './larder.ts';
import { canSee } from './lights.ts';
import { inPlainSight, paceIn, rangeIn } from './weather.ts';
import { deckOf, goUp, heightOf, isHigh, mayGoUp, nodeAt, offGround, onTop, reachable, sameFloor, toward, walksOf, walkTop, wayUp, whyNoWay } from './walks.ts';
import { ladderNear } from './siege.ts';
import { roofPosts } from './stairs.ts';
import { canDo, canLoose, endStance, isTactic, looseVolley, marchSpeed, riddenShare, stanceBlow, stepStance, tacticProblem, topSpeed, volleyRange } from './tactics.ts';
import { addSoldier, emit } from './state.ts';
import { companyGone } from './mercs.ts';
import { addToStores, takeRecipe } from './stores.ts';
import type { Building, Command, SimState, Squad, SquadOrder, Unit, UnitInput } from './types.ts';
import { moveBy } from './units.ts';
import { valleyFor } from './valley.ts';
import { standing } from './warlords.ts';
import { seatLevel } from './seat.ts';
import { squadRoom, squadsFree } from './upgrades.ts';
import { menHp } from './noble.ts';

const IDLE: UnitInput = { mx: 0, mz: 0, attack: -1 };
const TYPE_NAME: Record<SquadType, string> = { pike: 'Pikemen', knight: 'Knights', archer: 'Archers', cavalry: 'Cavalry' };
const ORDINAL = ['1st', '2nd', '3rd'];

/** Who soldiers fight: raiders (bandits too) and rams. */
export const isFoe = (u: Unit): boolean => (u.kind === 'raider' || u.kind === 'ram') && u.hp > 0;

// ---- This tick's army, built by stepArmy (derived data, never saved) ----

interface Ctx {
  squads: Map<number, Squad>;
  men: Map<number, Unit[]>;
  foes: Unit[];
  /** 8a: the foes on the ground, and those up on the walls. */
  low: Unit[];
  high: Unit[];
  soldiers: Unit[];
  keepX: number;
  keepZ: number;
  /** 7d: march speed share per squad id, for squads marching in a group. */
  pace: Map<number, number>;
  /** 9: the general while the player drives him: whom squads told to follow walk behind. */
  general: Unit | null;
  /** 9v: squads that loose a volley this tick. */
  volley: Set<number>;
}
const EMPTY: Ctx = { squads: new Map(), men: new Map(), foes: [], low: [], high: [], soldiers: [], keepX: 0, keepZ: 0, pace: new Map(), general: null, volley: new Set() };
let ctx: Ctx = EMPTY;

/** Any soldiers on the field this tick? (sim.ts skips the army's work for raiders when not.) */
/** 8: the town's soldiers out this tick, and a soldier's type (for the raiders' tactics). */
export const soldiersOut = (): readonly Unit[] => ctx.soldiers;
export const squadOf = (m: Unit): Squad | undefined => ctx.squads.get(m.squad);
export const typeOf = (m: Unit): SquadType | undefined => ctx.squads.get(m.squad)?.type;

export const armyOut = (): boolean => ctx.soldiers.length > 0;

// ---- Formation ----

/**
 * Ranks and files for n men of a type: at most the type's ranks, and at least six abreast (a line
 * wide enough to bar a road). 7d: `width` (men abreast, from a line the player drew) overrides the
 * six, kept between 1 and n and never so narrow that it needs more than the type's ranks.
 */
export function formation(type: SquadType, n: number, width = 0): { ranks: number; cols: number } {
  if (width > 0 && n > 0) {
    const cols = Math.max(Math.ceil(n / SOLDIER[type].ranks), Math.min(n, Math.floor(width)));
    return { ranks: Math.ceil(n / cols), cols };
  }
  const ranks = Math.max(1, Math.min(SOLDIER[type].ranks, Math.ceil(n / 6)));
  return { ranks, cols: Math.max(1, Math.ceil(n / ranks)) };
}

/** A slot's offset from the banner: side (to the right, m) and back (behind the front rank, m). */
export function slotOffset(type: SquadType, n: number, slot: number, width = 0): [number, number] {
  const { ranks, cols } = formation(type, n, width);
  const rank = Math.floor(slot / cols);
  const inRank = rank < ranks - 1 ? cols : Math.max(1, n - cols * (ranks - 1));
  const col = slot - rank * cols;
  return [(col - (inRank - 1) / 2) * SOLDIER[type].gap, rank * SOLDIER[type].depth];
}

/** Rank of a slot (0 = the front). */
export function rankOf(q: Squad, n: number, slot: number): number {
  if (q.order === 'walls' && q.posts.length) return 0;
  return Math.floor(slot / formation(q.type, n, q.cols).cols);
}

/** Where a slot stands now, in metres. */
export function slotPos(q: Squad, n: number, slot: number, keepX = ctx.keepX, keepZ = ctx.keepZ): [number, number] {
  if (q.order === 'walls' && q.posts.length && q.state !== 'broken') {
    const len = q.posts.length / 2;
    const i = slot % len;
    const layer = Math.floor(slot / len);
    let x = q.posts[i * 2]!;
    let z = q.posts[i * 2 + 1]!;
    if (layer > 0) {
      // More men than posts: the rest stand a step further in.
      const dx = keepX - x;
      const dz = keepZ - z;
      const d = Math.sqrt(dx * dx + dz * dz) || 1;
      x += (dx / d) * 1.6 * layer;
      z += (dz / d) * 1.6 * layer;
    }
    return [x, z];
  }
  const [wide, back] = slotOffset(q.type, n, slot, q.cols);
  const side = q.stance === 'shields' ? wide * SHIELDS.gap : wide; // 9v: shield to shield
  // Right of the facing (fx, fz) is (-fz, fx).
  return [q.ax - q.fz * side - q.fx * back, q.az + q.fx * side - q.fz * back];
}

/**
 * Gives every man a slot 0..n-1. A gap is filled by the man behind it (so the front line closes
 * up from the rank behind), else by a man without a slot, else by the rearmost man.
 */
export function fillSlots(q: Squad, men: Unit[]): void {
  const n = men.length;
  const taken: (Unit | null)[] = new Array<Unit | null>(n).fill(null);
  const free: Unit[] = [];
  for (const m of men) {
    if (m.slot >= 0 && m.slot < n && !taken[m.slot]) taken[m.slot] = m;
    else free.push(m);
  }
  const cols = q.order === 'walls' && q.posts.length ? n : formation(q.type, n, q.cols).cols;
  for (let k = 0; k < n; k++) {
    if (taken[k]) continue;
    let src: Unit | null = null;
    const behind = k + cols;
    if (behind < n && taken[behind]) {
      src = taken[behind]!;
      taken[behind] = null;
    } else if (free.length) src = free.shift()!;
    else {
      for (let j = n - 1; j > k; j--) {
        if (taken[j]) {
          src = taken[j]!;
          taken[j] = null;
          break;
        }
      }
    }
    if (!src) continue;
    taken[k] = src;
    src.slot = k;
  }
}

// ---- Squads: raising, orders, sending home ----

/** A new, empty squad with its banner at (x, z). */
export function newSquad(s: SimState, type: SquadType, x: number, z: number, want: number, barracks: number): Squad {
  const used = new Set(s.squads.filter((q) => q.type === type).map((q) => q.name));
  let k = 1;
  while (used.has(`${ORDINAL[k - 1] ?? `${k}th`} ${TYPE_NAME[type]}`)) k++;
  const q: Squad = {
    id: s.nextId++, type, side: 0, barded: false, steel: false, name: `${ORDINAL[k - 1] ?? `${k}th`} ${TYPE_NAME[type]}`, barracks,
    want: clampSize(want), order: 'hold', ax: x, az: z, gx: x, gz: z, fx: 0, fz: 1, ofx: 0, ofz: 0,
    target: -1, posts: [], state: 'ready', timer: 0, peak: 0, flankX: -1, flankZ: 0, flanking: false, lost: 0, cols: 0, group: 0, placed: false,
    stay: false, out: false, hx: x, hz: z, hired: false,
    stance: '', own: false, aimX: 0, aimZ: 0, clock: 0,
  };
  s.squads.push(q);
  return q;
}

const clampSize = (n: number): number => Math.max(SQUAD.size[0], Math.min(SQUAD.size[1], Math.floor(n) || SQUAD.defaultSize));

/** Where a barracks' men (9l: or the hall's) muster: just outside its south side. */
function musterOf(b: Building): [number, number] {
  return [(b.x + 1.5) * TILE, (b.y + BUILDINGS[b.kind].size) * TILE + 2.5];
}
/** 9l: the most men a squad may have: the hall's own is small. */
export const mostMen = (s: SimState, q: Pick<Squad, 'barracks'>): number => (s.buildings.some((b) => b.id === q.barracks && b.kind === 'keep') ? SQUAD.hall : SQUAD.size[1]);

/** The 'recruit' command: a new squad at a barracks (the first finished one with room when id is -1; 9l: else the hall's own small one). */
export function recruit(s: SimState, barracks: number, type: SquadType, size: number): Squad | null {
  if (!SOLDIER[type]) return null;
  const room = (b: Building): boolean => s.squads.filter((q) => q.barracks === b.id).length < squadRoom(s, b);
  const b = barracks >= 0 ? s.buildings.find((o) => o.id === barracks && room(o)) : s.buildings.find((o) => o.kind === 'barracks' && room(o)) ?? s.buildings.find(room);
  if (!b) {
    const any = s.buildings.some((o) => o.kind === 'barracks' && o.work === 0);
    emit(s, 'denied', any ? 'Your barracks are full: enlarge one or build another to raise more squads.' : seatLevel(s) >= 1 ? 'The hall trains one squad: build a barracks for more.' : 'Raise the camp to a hall first: it trains your first squad.');
    return null;
  }
  const [x, z] = musterOf(b);
  const q = newSquad(s, type, x, z, b.kind === 'keep' ? Math.min(size, SQUAD.hall) : size, b.id);
  emit(s, 'recruited', `${q.name} is being raised at the ${b.kind === 'keep' ? 'hall' : 'barracks'} (${q.want} men).`, b);
  return q;
}

/** The dev 'squad' command: a full squad standing in formation at (x, z), no barracks or kit. */
export function spawnSquad(s: SimState, type: SquadType, size: number, x: number, z: number, fx = 0, fz = 1, side: 0 | 1 = 0): Squad | null {
  if (!SOLDIER[type]) return null;
  const q = newSquad(s, type, clampMetres(x), clampMetres(z), size, -1);
  q.side = side;
  const d = Math.sqrt(fx * fx + fz * fz);
  if (d > 1e-6) {
    q.fx = r4(fx / d);
    q.fz = r4(fz / d);
  }
  for (let k = 0; k < q.want; k++) {
    const [px, pz] = slotPos(q, q.want, k, 0, 0);
    const u = addSoldier(s, clampMetres(px), clampMetres(pz), fullHp(s, q), q.id);
    u.slot = k;
  }
  return q;
}

/** The 'resize' command. */
export function resizeSquad(s: SimState, id: number, size: number): void {
  const q = s.squads.find((o) => o.id === id);
  if (!q || q.hired) return; // 9l: a company comes as it is
  q.want = Math.min(clampSize(size), mostMen(s, q));
  // Men past the new size go home, the back of the formation (highest slots) first.
  const men = s.units.filter((u) => u.kind === 'soldier' && u.squad === id && u.hp > 0).sort((a, b) => a.slot - b.slot || a.id - b.id);
  for (const u of men.slice(q.want)) sendHome(s, u, q);
}

/** A soldier back to being a villager, his kit back to the stores. */
function sendHome(s: SimState, u: Unit, q: Squad): void {
  u.kind = 'villager';
  u.hp = VILLAGER.hp;
  u.squad = -1;
  u.slot = -1;
  u.attackCd = 0;
  u.timer = 0;
  u.task = 'idle';
  u.job = -1;
  u.home = -1;
  u.hunger = 0;
  for (const [r, n] of Object.entries(kitOf(q)) as [Resource, number][]) addToStores(s, r, n);
  if (q.type === 'cavalry') s.horses++; // 7h: his horse goes back to the stable
}

/** What arming the next man of a squad takes from the stores (7h: and iron for his horse's armour). */
export function kitOf(q: Squad): Partial<Record<Resource, number>> {
  const kit: Partial<Record<Resource, number>> = { ...SOLDIER[q.type].kit };
  if (q.barded) kit.iron = (kit.iron ?? 0) + CAVALRY.bardIron;
  if (q.steel) {
    kit.steelarms = kit.weapons;
    delete kit.weapons;
  }
  return kit;
}

/** A fresh man's hp in this squad. */
export const fullHp = (s: SimState, q: Squad): number => q.hired ? SOLDIER[q.type].hp : Math.round(SOLDIER[q.type].hp * (q.steel ? STEEL.hp : 1) * menHp(s)) + (q.barded ? CAVALRY.bardHp : 0);

const menOf = (s: SimState, q: Squad): Unit[] => s.units.filter((u) => u.kind === 'soldier' && u.squad === q.id && u.hp > 0);

/** 9e: why a squad can't be armed with steel now, or null. */
export function steelProblem(s: SimState, q: Squad): string | null {
  if (q.hired) return 'Mercenaries see to their own arms.';
  if (q.steel) return 'They carry steel already.';
  if (q.state !== 'ready') return 'They are in no state to change weapons: wait until the fight is over.';
  const men = menOf(s, q).length;
  if (!men) return 'There is nobody in this squad yet.';
  return s.steelarms < men ? `Steel for all of them takes ${men} steel weapons (you have ${s.steelarms}): a forge makes steel, a smithy the weapons.` : null;
}

/** 9e, the 'steel' command: a steel weapon for each man, his old one back to the stores. */
export function armSteel(s: SimState, id: number): void {
  const q = s.squads.find((o) => o.id === id && !o.side);
  if (!q) return;
  const why = steelProblem(s, q);
  if (why) {
    emit(s, 'denied', why);
    return;
  }
  const before = fullHp(s, q);
  q.steel = true;
  const men = menOf(s, q);
  for (const u of men) u.hp += fullHp(s, q) - before;
  s.steelarms -= men.length;
  addToStores(s, 'weapons', men.length);
  emit(s, 'recruited', `${q.name} carry steel now.`);
}

/** Why a squad's horses can't be armoured now, or null. */
export function bardProblem(s: SimState, q: Squad): string | null {
  if (q.hired) return 'Mercenaries see to their own arms.';
  if (q.type !== 'cavalry') return 'Only cavalry have horses to armour.';
  if (q.barded) return 'Their horses wear armour already.';
  if (!s.buildings.some((b) => b.kind === 'stable' && b.work === 0)) return 'Horses are armoured at a stable: build one first.';
  if (q.state !== 'ready') return 'They are in no state to change horses: wait until the fight is over.';
  const cost = CAVALRY.bardIron * s.units.filter((u) => u.kind === 'soldier' && u.squad === q.id && u.hp > 0).length;
  return s.iron < cost ? `Armour for their horses takes ${cost} iron.` : null;
}

/** 7h, the 'bard' command: armour for a cavalry squad's horses, paid at once for the riders it has. */
export function bard(s: SimState, id: number): void {
  const q = s.squads.find((o) => o.id === id);
  if (!q) return;
  const why = bardProblem(s, q);
  if (why) {
    emit(s, 'denied', why);
    return;
  }
  q.barded = true;
  for (const u of s.units) if (u.kind === 'soldier' && u.squad === id && u.hp > 0) {
    s.iron -= CAVALRY.bardIron;
    u.hp += CAVALRY.bardHp;
  }
  emit(s, 'recruited', `${q.name} ride armoured horses now.`);
}

/** The 'disband' command: the men go back to being villagers, their kit back to the stores. */
export function disband(s: SimState, id: number): void {
  const q = s.squads.find((o) => o.id === id);
  if (!q) return;
  if (q.hired) {
    companyGone(s, q, `${q.name} are paid off and go.`); // 9l
    return;
  }
  for (const u of s.units) if (u.kind === 'soldier' && u.squad === id) sendHome(s, u, q);
  s.squads = s.squads.filter((o) => o !== q);
  emit(s, 'recruited', `${q.name} is sent home.`);
}

/** The 'order' command. Broken squads don't listen until they've rallied. */
export function orderSquad(s: SimState, c: Extract<Command, { t: 'order' }>): void {
  const q = s.squads.find((o) => o.id === c.squad);
  if (!q || q.state === 'broken') return;
  const x = clampMetres(c.x ?? q.ax);
  const z = clampMetres(c.z ?? q.az);
  if (isTactic(c.order)) {
    const why = tacticProblem(q, c.order);
    if (why !== null) {
      emit(s, 'denied', why);
      return;
    }
    if (c.order !== 'charge') {
      takeStance(s, q, c.order, x, z);
      return;
    }
  }
  const order = c.order as SquadOrder;
  let gx = x;
  let gz = z;
  let ofx = 0;
  let ofz = 0;
  let target = -1;
  let posts: number[] = [];
  switch (order) {
    case 'hold':
      gx = q.ax;
      gz = q.az;
      break;
    case 'move':
    case 'attack':
    case 'charge':
      break;
    case 'walls': {
      const w = wallPosts(s, q, x, z);
      if (typeof w === 'string') {
        emit(s, 'denied', w);
        return;
      }
      posts = w.posts;
      [gx, gz, ofx, ofz] = [w.cx, w.cz, w.fx, w.fz];
      break;
    }
    case 'gate': {
      const g = gatePost(s, c.target ?? -1, x, z);
      if (!g) {
        emit(s, 'denied', 'No gate near there to guard.');
        return;
      }
      target = g.gate;
      [gx, gz, ofx, ofz] = [g.x, g.z, g.fx, g.fz];
      break;
    }
    case 'camp': {
      if (!s.territory) return;
      const v = valleyFor(s.seed);
      const r = c.target ?? v.regionOf[tileIndex(tileOfMetres(x), tileOfMetres(z))]!;
      if (s.regions[r]?.camp !== 'held') {
        emit(s, 'denied', 'There is no bandit camp there.');
        return;
      }
      target = r;
      gx = (v.regions[r]!.hx + 0.5) * TILE;
      gz = (v.regions[r]!.hy + 0.5) * TILE;
      break;
    }
    default:
      return;
  }
  if (c.fx !== undefined && c.fz !== undefined) {
    const d = Math.sqrt(c.fx * c.fx + c.fz * c.fz);
    if (d > 1e-6) {
      ofx = r4(c.fx / d);
      ofz = r4(c.fz / d);
    }
  }
  // 9v: a tactic lasts until the next order, but a shield wall marches.
  if (order !== 'move' || q.stance !== 'shields') endStance(q);
  q.order = order;
  q.gx = r4(gx);
  q.gz = r4(gz);
  q.ofx = ofx;
  q.ofz = ofz;
  q.target = target;
  q.posts = posts;
  q.flanking = false;
  q.flankX = -1;
  // 7m: archers have first pick up top: squads whose posts they took find others.
  if (order === 'walls' && q.type === 'archer') {
    const mine = new Set(postKeys(posts));
    for (const o of s.squads) {
      if (o === q || o.side !== q.side || o.type === 'archer' || o.order !== 'walls' || o.state === 'broken' || !postKeys(o.posts).some((k) => mine.has(k))) continue;
      const w = wallPosts(s, o, o.gx, o.gz);
      if (typeof w !== 'string') o.posts = w.posts;
    }
  }
  // 7d: a line's width, marching together, and archers staying where they're put.
  if (c.cols !== undefined) q.cols = Math.max(0, Math.min(SQUAD.size[1], Math.floor(c.cols) || 0));
  if (order !== 'hold') q.placed = false;
  // 9l: told to hold, or put in a line: they stay there. Any other order done, they defend the town from where it left them.
  q.stay = order === 'hold' || (order === 'move' && (c.cols !== undefined || c.fx !== undefined));
  q.out = false;
  const group = order === 'move' ? Math.floor(c.group ?? 0) : 0;
  if (group > 0 && group === q.id) {
    // The lead of a new group: squads left in an older group under its id march on their own.
    for (const o of s.squads) if (o.group === group) o.group = 0;
  }
  q.group = group > 0 ? group : 0;
  if (q.state === 'rally') {
    q.state = 'ready';
    q.timer = 0;
  }
}

/** 9v: the 'order' command for a stance: a shield wall or braced pikes where they are (a march goes on behind the shields), or a volley at (x, z). */
function takeStance(s: SimState, q: Squad, stance: 'shields' | 'brace' | 'volley', x: number, z: number): void {
  if (stance === 'volley') {
    // From a wall they shoot from their posts; on the ground they walk into range first.
    const up = q.order === 'walls';
    const dx = x - q.ax;
    const dz = z - q.az;
    const d = Math.sqrt(dx * dx + dz * dz);
    const far = d - (volleyRange(s, up) - 3);
    if (up && far > 0) {
      emit(s, 'denied', 'That is too far to reach from the wall.');
      return;
    }
    if (!up) {
      setHold(q);
      if (far > 0) {
        q.order = 'move';
        q.gx = r4(q.ax + (dx / d) * far);
        q.gz = r4(q.az + (dz / d) * far);
      }
      [q.ofx, q.ofz] = d > 1 ? [r4(dx / d), r4(dz / d)] : [0, 0];
      q.placed = true;
    }
    q.aimX = r4(x);
    q.aimZ = r4(z);
    q.clock = 0;
  } else if (stance === 'brace' || (q.order !== 'move' && q.order !== 'hold')) setHold(q);
  if (q.state === 'rally') {
    q.state = 'ready';
    q.timer = 0;
  }
  if (q.order !== 'move') q.group = 0;
  q.stance = stance;
  q.own = false;
}

const r4 = (v: number): number => Math.round(v * 1e4) / 1e4;
const clampMetres = (m: number): number => Math.min(GRID * TILE - 0.5, Math.max(0.5, m));

/** 7j: archers' posts on a tower's floor (metres from its middle). */
export const TOWER_POSTS: readonly (readonly [number, number])[] = [[0, -0.5], [-0.45, 0.35], [0.45, 0.35]].slice(0, WALK.perTower) as [number, number][];

const postKeys = (posts: number[]): string[] => posts.flatMap((v, i) => (i % 2 ? [] : [`${v},${posts[i + 1]}`]));

/**
 * Man the walls. 7m: posts up top first, for every foot squad: archers on towers' roofs and floors and
 * along the walks, the others in what the archers leave free along the walks (from there they reach
 * down over the parapet); then open tiles just inside the walls (archers a tile further in). Returns
 * why not, when the stone wall there can't be got onto or there's no wall.
 */
function wallPosts(s: SimState, q: Squad, x: number, z: number): { posts: number[]; cx: number; cz: number; fx: number; fz: number } | string {
  const keep = keepOf(s);
  const none = 'No wall near there to man.';
  if (!keep) return none;
  const doors = new Set(walksOf(s).towers.map((t) => t.plan.doorTile));
  // The wall nearest the click: is it one nobody can get onto?
  let near = -1;
  let nd = Infinity;
  const kx = keep.x + 1.5;
  const ky = keep.y + 1.5;
  const R = SQUAD.wallR / TILE;
  const tx = x / TILE;
  const ty = z / TILE;
  const out: [number, number, number][] = [];
  const seen = new Set<number>();
  let fx = 0;
  let fz = 0;
  for (let y = Math.floor(ty - R); y <= Math.ceil(ty + R); y++) {
    for (let x2 = Math.floor(tx - R); x2 <= Math.ceil(tx + R); x2++) {
      if (x2 < 1 || y < 1 || x2 >= GRID - 1 || y >= GRID - 1) continue;
      if ((x2 + 0.5 - tx) ** 2 + (y + 0.5 - ty) ** 2 > R * R) continue;
      const b = findBuilding(s, s.grid[tileIndex(x2, y)]!);
      if (!b || (b.kind !== 'wall' && b.kind !== 'gate' && b.kind !== 'tower')) continue;
      const dw = (x2 + 0.5 - kx) ** 2 + (y + 0.5 - ky) ** 2;
      const dc = (x2 + 0.5 - tx) ** 2 + (y + 0.5 - ty) ** 2;
      if (dc < nd) {
        nd = dc;
        near = tileIndex(x2, y);
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x2 + dx;
        const ny = y + dy;
        if (s.grid[tileIndex(nx, ny)]) continue;
        if ((nx + 0.5 - kx) ** 2 + (ny + 0.5 - ky) ** 2 >= dw) continue; // the keep's side only
        let px = nx;
        let py = ny;
        if (q.type === 'archer') {
          // Archers a tile further in, if it's open.
          if (s.grid[tileIndex(nx + dx, ny + dy)]) continue;
          px = nx + dx;
          py = ny + dy;
        }
        const t = tileIndex(px, py);
        if (seen.has(t) || doors.has(t)) continue; // 7m: nobody stands in a stair tower's door
        seen.add(t);
        // Melee hug the wall (0.35 m from its face); archers stand in the middle of their tile.
        const hug = q.type === 'archer' ? 0 : 0.65;
        const mx = (px + 0.5) * TILE - dx * hug;
        const mz = (py + 0.5) * TILE - dy * hug;
        out.push([(mx - x) ** 2 + (mz - z) ** 2, mx, mz]);
        fx += dx;
        fz += dy;
      }
    }
  }
  const stoneShut = near >= 0 && isHigh(s, near) && !reachable(s, near);
  // 7j, 7m: posts up top that others don't hold (archers leave only other archers' alone).
  const high: [number, number, number][] = [];
  if (mayGoUp(q.type)) {
    const held = new Set(s.squads.flatMap((o) => (o === q || o.order !== 'walls' || (q.type === 'archer' && o.type !== 'archer') ? [] : postKeys(o.posts))));
    const post = (mx: number, mz: number): void => {
      if (!held.has(`${r4(mx)},${r4(mz)}`)) high.push([(mx - x) ** 2 + (mz - z) ** 2, mx, mz]);
    };
    for (const n of walksOf(s).nodes.values()) {
      if (n.engine >= 0) continue; // 7n: room for its crew only
      const half = n.tower ? 1 : 0.5;
      const mx = ((n.t % GRID) + half) * TILE;
      const mz = (Math.floor(n.t / GRID) + half) * TILE;
      if ((mx - x) ** 2 + (mz - z) ** 2 > (R * TILE) ** 2 || !reachable(s, n.t)) continue;
      const wall = !n.tower && deckOf(s, n.t) === WALK.deck.wall;
      if (wall) post(mx, mz);
      else if (q.type !== 'archer') continue; // a blade reaches nobody from a tower's top
      else if (n.tower) for (const [px, pz] of roofPosts(n.tower.b, n.tower.plan.turn)) post(px, pz);
      else for (const [ox, oz] of TOWER_POSTS) post(mx + ox, mz + oz);
    }
  }
  if (stoneShut) return whyNoWay(s, near);
  if (!out.length && !high.length) return none;
  const order = (a: [number, number, number], b: [number, number, number]): number => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  out.sort(order);
  high.sort(order);
  const keepN = [...high, ...out].slice(0, Math.max(q.want, 1));
  const posts: number[] = [];
  let cx = 0;
  let cz = 0;
  for (const [, mx, mz] of keepN) {
    posts.push(r4(mx), r4(mz));
    cx += mx;
    cz += mz;
  }
  cx /= keepN.length;
  cz /= keepN.length;
  // The banner stands on the ground: in from the wall, toward the keep.
  if (high.length) {
    const ex = kx * TILE - cx;
    const ez = ky * TILE - cz;
    const e = Math.sqrt(ex * ex + ez * ez) || 1;
    for (let k = 0; k < 8 && s.grid[tileIndex(tileOfMetres(cx), tileOfMetres(cz))]; k++) {
      cx += ex / e;
      cz += ez / e;
    }
  }
  const d = Math.sqrt(fx * fx + fz * fz) || 1;
  return { posts, cx, cz, fx: r4(fx / d), fz: r4(fz / d) };
}

/** Guard a gate: the open tile just inside it (on the keep's side), facing out through it. */
function gatePost(s: SimState, gateId: number, x: number, z: number): { gate: number; x: number; z: number; fx: number; fz: number } | null {
  const keep = keepOf(s);
  if (!keep) return null;
  let gate: Building | null = gateId >= 0 ? findBuilding(s, gateId) : null;
  if (gate && gate.kind !== 'gate') gate = null;
  if (!gate) {
    let best = (SQUAD.wallR + 2) ** 2;
    for (const b of s.buildings) {
      if (b.kind !== 'gate') continue;
      const d = ((b.x + 0.5) * TILE - x) ** 2 + ((b.y + 0.5) * TILE - z) ** 2;
      if (d < best) {
        best = d;
        gate = b;
      }
    }
  }
  if (!gate) return null;
  const kx = keep.x + 1.5;
  const ky = keep.y + 1.5;
  let pick: [number, number] | null = null;
  let pd = Infinity;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const nx = gate.x + dx;
    const ny = gate.y + dy;
    if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID || s.grid[tileIndex(nx, ny)]) continue;
    const d = (nx + 0.5 - kx) ** 2 + (ny + 0.5 - ky) ** 2;
    if (d < pd) {
      pd = d;
      pick = [dx, dy];
    }
  }
  if (!pick) return null;
  // The banner (the front rank's middle) a step inside the gate.
  const [dx, dy] = pick;
  return { gate: gate.id, x: (gate.x + 0.5 + dx * 1.2) * TILE, z: (gate.y + 0.5 + dy * 1.2) * TILE, fx: -dx, fz: -dy };
}

// ---- Each tick ----

/** Once a tick before the units act: training, the squads' state and banners. */
export function stepArmy(s: SimState): void {
  if (s.squads.length === 0) {
    ctx = EMPTY;
    return;
  }
  const keep = keepOf(s);
  const c: Ctx = {
    squads: new Map(s.squads.map((q) => [q.id, q])),
    men: new Map(s.squads.map((q) => [q.id, [] as Unit[]])),
    foes: [],
    low: [],
    high: [],
    soldiers: [],
    keepX: keep ? (keep.x + 1.5) * TILE : (GRID * TILE) / 2,
    keepZ: keep ? (keep.y + 1.5) * TILE : (GRID * TILE) / 2,
    pace: new Map(),
    volley: new Set(),
    general: s.general.driven ? s.units.find((u) => u.id === s.general.unit && u.hp > 0) ?? null : null,
  };
  for (const u of s.units) {
    if (u.hp <= 0) continue;
    if (u.kind === 'soldier') {
      const q = c.squads.get(u.squad);
      c.men.get(u.squad)?.push(u);
      if (q?.side) c.foes.push(u); // 7h: an enemy squad's man
      else c.soldiers.push(u);
    } else if (isFoe(u)) c.foes.push(u);
  }
  for (const e of c.foes) if (!offGround(e)) c.low.push(e);
  else if (e.up && e.climbTo < 0) c.high.push(e);
  c.pace = groupPace(s.squads);
  ctx = c;
  train(s, c);
  for (const q of s.squads) stepSquad(s, q, c.men.get(q.id)!, c);
  for (const q of s.squads.filter((o) => o.hired && c.men.get(o.id)!.length === 0)) companyGone(s, q, `${q.name} are no more.`); // 9l
  // A squad with no men and no barracks to refill it is gone.
  s.squads = s.squads.filter((q) => c.men.get(q.id)!.length > 0 || q.barracks >= 0);
}

/** 9l: each morning, while weapons for a squad lie unused and nobody has been raised, the town says so. */
export function armsHint(s: SimState): void {
  if (s.weapons < SQUAD.hallArms || s.squads.some((q) => !q.side && !q.hired) || s.nextRaid >= 1e5) return;
  const free = squadsFree(s);
  if (free.hall + free.barracks > 0) emit(s, 'idle', `${Math.floor(s.weapons)} weapons lie unused, enough for a squad: raise one in the Army panel.`);
}

/** Every trainTicks, each barracks turns a free villager into a soldier for its first squad short of men. */
function train(s: SimState, c: Ctx): void {
  if (s.tick % SQUAD.trainTicks !== 0) return;
  for (const b of s.buildings) {
    if (squadRoom(s, b) === 0) continue;
    const q = s.squads.find((o) => o.barracks === b.id && o.state === 'ready' && c.men.get(o.id)!.length < o.want);
    if (!q) continue;
    // Never below the builders' reserve.
    let villagers = 0;
    for (const u of s.units) if (u.kind === 'villager') villagers++;
    if (villagers <= s.reserve) continue;
    const kit = kitOf(q);
    if (q.type === 'cavalry' && s.horses < 1) {
      if (s.tick % (SQUAD.trainTicks * 8) === 0) emit(s, 'idle', `${q.name} waits for a horse: buy one at the stable.`);
      continue;
    }
    for (const [r, n] of Object.entries(kit) as [Resource, number][]) if (s[r] < n) {
      if (s.tick % (SQUAD.trainTicks * 8) === 0) emit(s, 'idle', `${q.name} waits for ${GOOD_WORD[r]} to arm its next man.`);
      return;
    }
    const [mx, mz] = musterOf(b);
    let pick: Unit | null = null;
    let pd = Infinity;
    for (const u of s.units) {
      if (u.kind !== 'villager' || u.task === 'sheltered') continue;
      const d = (u.x - mx) ** 2 + (u.z - mz) ** 2;
      if (d < pd) {
        pd = d;
        pick = u;
      }
    }
    if (!pick) continue;
    takeRecipe(s, kit);
    if (q.type === 'cavalry') s.horses--;
    removeVillager(s, pick);
    const men = c.men.get(q.id)!;
    const u = addSoldier(s, clampMetres(mx), clampMetres(mz - 1.5), fullHp(s, q), q.id);
    men.push(u);
    c.soldiers.push(u);
    if (men.length === q.want) emit(s, 'recruited', `${q.name} is ready: ${q.want} men.`, u);
  }
}

/** The closest any of the men is to any foe (m), with the foe. */
function contactOf(q: Squad, men: Unit[], foes: Unit[]): number {
  let best = Infinity;
  for (const e of foes) {
    if (Math.abs(e.x - q.ax) > 60 || Math.abs(e.z - q.az) > 60) continue;
    for (const m of men) {
      const d = (e.x - m.x) ** 2 + (e.z - m.z) ** 2;
      if (d < best) best = d;
    }
  }
  return Math.sqrt(best);
}

function stepSquad(s: SimState, q: Squad, men: Unit[], c: Ctx): void {
  const n = men.length;
  if (n === 0) {
    q.state = 'ready';
    q.peak = 0;
    q.timer = 0;
    // Waiting for men: the banner stands at the barracks.
    const b = q.barracks >= 0 ? findBuilding(s, q.barracks) : null;
    if (b) [q.ax, q.az] = [q.gx, q.gz] = [q.hx, q.hz] = musterOf(b).map(r4) as [number, number];
    return;
  }
  fillSlots(q, men);
  const foes = foesOf(q, c);
  const contact = contactOf(q, men, foes);

  if (q.state === 'broken') {
    // Running to the keep's door; the banner goes with the men.
    const [rx, rz] = rallyPoint(s, c);
    let mx = 0;
    let mz = 0;
    for (const m of men) {
      mx += m.x;
      mz += m.z;
    }
    q.ax = r4(mx / n);
    q.az = r4(mz / n);
    q.gx = rx;
    q.gz = rz;
    if ((q.ax - rx) ** 2 + (q.az - rz) ** 2 < 8 * 8) {
      q.state = 'rally';
      q.timer = SQUAD.rallyTicks;
      q.order = 'hold';
      q.stay = q.out = false;
      [q.hx, q.hz] = [rx, rz];
      q.posts = [];
      q.target = -1;
      q.ofx = 0;
      q.ofz = 0;
    }
    return;
  }
  if (q.state === 'rally') {
    if (--q.timer <= 0) {
      q.state = 'ready';
      q.timer = 0;
      q.peak = 0;
      emit(s, 'squadRallied', `${q.name} has rallied at the keep.`, men[0]);
    }
  } else {
    if (contact <= SQUAD.fightR) {
      if (q.state === 'ready') {
        q.state = 'fighting';
        q.peak = n;
      }
      q.timer = 0;
    } else if (q.state === 'fighting' && ++q.timer > 5 * TICK_HZ) {
      q.state = 'ready';
      q.timer = 0;
      q.peak = 0;
    }
    if (q.state === 'fighting' && q.peak >= 4 && n <= q.peak * (s.general.captive && !q.side ? SQUAD.breakAlone : SQUAD.breakShare)) {
      q.state = 'broken';
      endStance(q);
      q.flanking = false;
      q.placed = false;
      q.group = 0;
      emit(s, 'squadBroken', `${q.name} broke and is falling back to the keep.`, men[0]);
      return;
    }
  }

  if (stepStance(s, q, men, foes, c.squads)) c.volley.add(q.id);

  // Orders.
  let straight = false; // the banner walks straight (charges move with the band) instead of along the path field
  if (q.order === 'follow') {
    // 9: behind the general, one squad behind another; he goes in or falls: they stand where they are.
    const gu = c.general;
    if (!gu) setHold(q);
    else if ((s.tick + q.id) % CALL.every === 0) {
      let k = 0;
      for (const o of s.squads) if (o.id < q.id && o.order === 'follow' && !o.side) k++;
      const gap = CALL.gap + CALL.file * k;
      const dx = gu.x - q.ax;
      const dz = gu.z - q.az;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d > gap + 1.5) {
        q.gx = r4(gu.x - (dx / d) * gap);
        q.gz = r4(gu.z - (dz / d) * gap);
      } else {
        q.gx = q.ax;
        q.gz = q.az;
      }
    }
    straight = q.order === 'follow' && soldierLine(s, q.ax, q.az, q.gx, q.gz);
  } else if (q.order === 'camp') {
    const st = s.regions[q.target];
    if (!st || st.camp !== 'held') {
      setHold(q);
    } else {
      const v = valleyFor(s.seed);
      const hx = (v.regions[q.target]!.hx + 0.5) * TILE;
      const hz = (v.regions[q.target]!.hy + 0.5) * TILE;
      const near = (q.ax - hx) ** 2 + (q.az - hz) ** 2 <= SQUAD.campR ** 2 || contact <= SQUAD.fightR;
      if (near) {
        const band = bandOf(foes, hx, hz, CAMP.leash * TILE * (standing(s, q.target) ? 3 : 2), (e) => e.camp === q.target);
        if (band) {
          q.gx = r4(band.x);
          q.gz = r4(band.z);
          straight = true;
        }
      }
    }
  } else if (q.order === 'attack' || q.order === 'charge') {
    let band = bandOf(foes, q.gx, q.gz, 14);
    if (!band) {
      // Nobody left where it was sent: the nearest band within reach of the banner, or stand.
      let near: Unit | null = null;
      let nd = SQUAD.chargeR ** 2;
      for (const e of foes) {
        const d = (e.x - q.ax) ** 2 + (e.z - q.az) ** 2;
        if (d < nd) {
          nd = d;
          near = e;
        }
      }
      band = near ? bandOf(foes, near.x, near.z, 14) : null;
    }
    if (!band) setHold(q);
    else {
      q.gx = r4(band.x);
      q.gz = r4(band.z);
      straight = true;
      if (q.order === 'attack') planFlank(q, band, c); // 9v: a charge goes straight in
    }
  } else if (guards(s, q, c)) {
    straight = q.out;
  } else if (q.order === 'hold' && q.type === 'archer' && q.state !== 'rally' && !q.placed) {
    // Archers stand behind the nearest friendly line.
    const ally = screenAlly(q, c);
    if (ally) {
      q.gx = r4(ally.ax - ally.fx * SQUAD.screen);
      q.gz = r4(ally.az - ally.fz * SQUAD.screen);
      q.ofx = ally.fx;
      q.ofz = ally.fz;
      straight = true;
    }
  }
  if (q.order === 'walls') {
    q.ax = q.gx;
    q.az = q.gz;
    q.fx = q.ofx;
    q.fz = q.ofz;
    return;
  }
  // Flanking: out past the end of the friendly line first (posts[0..1]), then to the band's side.
  if (q.flanking && q.posts.length < 2) q.flanking = false;
  const hx = q.flanking ? q.posts[0]! : q.gx;
  const hz = q.flanking ? q.posts[1]! : q.gz;
  const arrived = marchBanner(s, q, men, hx, hz, straight || q.flanking);
  if (q.flanking) {
    if (arrived) q.posts = q.posts.slice(2);
    // On the last leg, a raider at the banner means it's in among them: go in.
    if (!q.posts.length || (q.posts.length === 2 && nearestFoe(q.ax, q.az, 3, foes))) {
      q.flanking = false;
      q.posts = [];
    }
  }
  if (arrived && q.order === 'move') {
    q.order = 'hold';
    q.placed = true;
    q.group = 0;
    [q.hx, q.hz] = [q.ax, q.az];
  }
}

/** 9, the 'call' command: the general's own orders to the squads round him. Men on the walls keep their posts; broken squads don't hear. */
export function callSquads(s: SimState, order: 'follow' | 'charge' | 'hold'): void {
  const g = s.general;
  const gu = g.driven ? s.units.find((u) => u.id === g.unit && u.hp > 0) : undefined;
  if (!gu) return;
  const near = s.squads.filter((q) => {
    if (q.side || q.state === 'broken' || q.order === 'walls' || !s.units.some((u) => u.squad === q.id && u.hp > 0)) return false;
    return q.order === 'follow' || (q.ax - gu.x) ** 2 + (q.az - gu.z) ** 2 <= CALL.r ** 2;
  });
  if (!near.length) {
    emit(s, 'denied', 'No squad near enough to hear him.');
    return;
  }
  const say = (what: string): void => emit(s, 'called', `${near.length === 1 ? near[0]!.name : `${near.length} squads`} ${what}`);
  if (order === 'charge') {
    // The raiders nearest to where he looks: a step aside counts like four further off.
    let foe: Unit | null = null;
    let best = Infinity;
    for (const u of s.units) {
      if (!isFoe(u) || u.hp <= 0) continue;
      const dx = u.x - gu.x;
      const dz = u.z - gu.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      const ahead = dx * g.fx + dz * g.fz;
      if (d > CALL.ahead || ahead < CALL.cos * d) continue;
      if (isNight(s.tick) && !canSee(s, gu.x, gu.z, u, true)) continue;
      const score = ahead + Math.abs(dx * g.fz - dz * g.fx) * 4;
      if (score < best) (best = score), (foe = u);
    }
    if (!foe) {
      emit(s, 'denied', 'He sees no raiders that way.');
      return;
    }
    // 9v: knights and horsemen charge, the rest go in as they do.
    for (const q of near) orderSquad(s, { t: 'order', squad: q.id, order: canDo(q.type, 'charge') ? 'charge' : 'attack', x: foe.x, z: foe.z });
    say(near.length === 1 ? 'charges!' : 'charge!');
    return;
  }
  for (const q of near) {
    orderSquad(s, { t: 'order', squad: q.id, order: 'hold' });
    if (order === 'follow') q.order = 'follow';
  }
  say(near.length === 1 ? (order === 'follow' ? 'follows him.' : 'holds here.') : order === 'follow' ? 'follow him.' : 'hold here.');
}

function setHold(q: Squad): void {
  q.order = 'hold';
  q.gx = q.hx = q.ax;
  q.gz = q.hz = q.az;
  q.out = false;
  q.target = -1;
  q.flanking = false;
}

/**
 * 9l: a squad with no order defends the town (GUARD). Sets its goal to the band it goes for (`out`), or back to its
 * place; true while it's out or on its way back. A squad told to hold, at a tactic, rallying or an enemy's never is.
 */
function guards(s: SimState, q: Squad, c: Ctx): boolean {
  if (q.order !== 'hold' || q.stay || q.side || q.stance !== '' || q.state === 'rally') {
    q.out = false;
    return false;
  }
  if ((s.tick + q.id) % GUARD.every === 0) {
    const foe = c.low.length ? intruder(s, q, c) : null;
    if (foe) {
      const band = bandOf(c.low, foe.x, foe.z, 14)!;
      let k = 0;
      if (q.type === 'archer') {
        const d = Math.sqrt((band.x - q.ax) ** 2 + (band.z - q.az) ** 2);
        k = d > GUARD.shoot ? GUARD.shoot / d : 1; // near enough: they stand and shoot
      }
      q.gx = r4(band.x + (q.ax - band.x) * k);
      q.gz = r4(band.z + (q.az - band.z) * k);
      q.out = true;
    } else if (q.out) {
      q.out = false;
      q.gx = q.hx;
      q.gz = q.hz;
    }
  }
  return q.out || (q.ax - q.hx) ** 2 + (q.az - q.hz) ** 2 > 1;
}

/** 9l: the raider nearest a squad with no order that it should go for, or null. */
function intruder(s: SimState, q: Squad, c: Ctx): Unit | null {
  const near: { e: Unit; d: number }[] = [];
  for (const e of c.low) if (e.camp < 0 && (e.x - q.hx) ** 2 + (e.z - q.hz) ** 2 <= GUARD.far ** 2) near.push({ e, d: (e.x - q.ax) ** 2 + (e.z - q.az) ** 2 });
  if (!near.length) return null;
  near.sort((a, b) => a.d - b.d || a.e.id - b.e.id);
  let help = 0;
  for (const m of c.soldiers) if ((m.x - q.ax) ** 2 + (m.z - q.az) ** 2 <= GUARD.help ** 2) help++;
  const seat = keepOf(s);
  for (const { e } of near) {
    const home = Math.sqrt((e.x - q.hx) ** 2 + (e.z - q.hz) ** 2);
    const atSeat = seat !== null && distToBuilding(seat, e.x, e.z) <= GUARD.seat;
    if (!atSeat && home > GUARD.close) {
      const comes = (home <= GUARD.near && soldierLine(s, q.ax, q.az, e.x, e.z)) || s.buildings.some((b) => !OUTWORKS.has(b.kind) && distToBuilding(b, e.x, e.z) <= GUARD.touch);
      if (!comes || bandOf(c.low, e.x, e.z, 14)!.n > help * GUARD.odds) continue;
    }
    return e;
  }
  return null;
}
/** What raiders may beat on without a squad going out to them: the walls and what stands on their line. */
const OUTWORKS: ReadonlySet<Building['kind']> = new Set(['wall', 'gate', 'tower', 'stairtower', 'enginetower', 'lamp', 'outpost']);

/** The middle of the foes within r of (x, z) (that pass `keep`), or null. */
function bandOf(foes: Unit[], x: number, z: number, r: number, keep?: (e: Unit) => boolean): { x: number; z: number; n: number } | null {
  let sx = 0;
  let sz = 0;
  let n = 0;
  for (const e of foes) {
    if (keep && !keep(e)) continue;
    if ((e.x - x) ** 2 + (e.z - z) ** 2 > r * r) continue;
    sx += e.x;
    sz += e.z;
    n++;
  }
  return n ? { x: sx / n, z: sz / n, n } : null;
}

/**
 * Flanking: when a charging squad comes within 30 m of its band and another squad's men are
 * already fighting the band (within 5 m of one of them), it goes out past the end of that line and
 * then to a point off the band's side (the side it's on; `flank` m or clear of both, whichever is
 * wider), and goes in from there. Decided once, by 8 m out at the latest.
 */
function planFlank(q: Squad, band: { x: number; z: number }, c: Ctx): void {
  if (q.flankX !== -1) return;
  const d2 = (q.ax - band.x) ** 2 + (q.az - band.z) ** 2;
  if (d2 > 30 * 30) return;
  const near = foesOf(q, c).filter((e) => (e.x - band.x) ** 2 + (e.z - band.z) ** 2 <= 14 * 14);
  let ally: Squad | null = null;
  for (const o of c.squads.values()) {
    if (o === q || o.side !== q.side || o.type === 'archer' || o.state === 'broken') continue;
    if ((c.men.get(o.id) ?? []).some((m) => near.some((e) => (m.x - e.x) ** 2 + (m.z - e.z) ** 2 <= 25))) {
      ally = o;
      break;
    }
  }
  if (!ally) {
    if (d2 <= 8 * 8) q.flankX = -2;
    return;
  }
  // Ally → band is the band's front; its side is across that line.
  let dx = band.x - ally.ax;
  let dz = band.z - ally.az;
  const d = Math.sqrt(dx * dx + dz * dz) || 1;
  dx /= d;
  dz /= d;
  let px = -dz;
  let pz = dx;
  if ((q.ax - band.x) * px + (q.az - band.z) * pz < 0) {
    px = -px;
    pz = -pz;
  }
  // Wide enough to clear both the friendly line and the band.
  const am = c.men.get(ally.id)!;
  let wide = (formation(ally.type, am.length, ally.cols).cols * SOLDIER[ally.type].gap) / 2;
  for (const e of near) wide = Math.max(wide, Math.abs((e.x - band.x) * px + (e.z - band.z) * pz));
  const out = Math.max(SQUAD.flank, wide + 3);
  q.flankX = r4(clampMetres(band.x + px * out));
  q.flankZ = r4(clampMetres(band.z + pz * out));
  // First out past the end of the friendly line, level with it (unless already out there).
  const lat = (q.ax - ally.ax) * px + (q.az - ally.az) * pz;
  q.posts = lat < out - 1 ? [r4(clampMetres(ally.ax + px * out)), r4(clampMetres(ally.az + pz * out))] : [];
  q.posts.push(q.flankX, q.flankZ);
  q.flanking = true;
}

/** An archer squad's screen: the nearest steady friendly melee squad with its banner within screenR. */
function screenAlly(q: Squad, c: Ctx): Squad | null {
  let best: Squad | null = null;
  let bd = SQUAD.screenR ** 2;
  for (const o of c.squads.values()) {
    if (o.side !== q.side || o.type === 'archer' || o.state === 'broken' || o.order === 'walls' || !(c.men.get(o.id)?.length)) continue;
    const d = (o.ax - q.gx) ** 2 + (o.az - q.gz) ** 2;
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}

/** The keep's door, where broken squads run and rally. */
function rallyPoint(s: SimState, c: Ctx): [number, number] {
  const keep = keepOf(s);
  if (!keep) return [c.keepX, c.keepZ];
  return [r4((keep.x + 1.5) * TILE), r4((keep.y + 3) * TILE + 4)];
}

/** An open tile at or near (tx, ty). */
function openNear(s: SimState, tx: number, ty: number): number {
  for (let r = 0; r <= 6; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = tx + dx;
        const y = ty + dy;
        if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
        if (!s.grid[tileIndex(x, y)]) return tileIndex(x, y);
      }
    }
  }
  return tileIndex(tx, ty);
}

/** The squad's path goal tile (an open tile at its goal). */
function goalTile(s: SimState, q: Squad): number {
  return openNear(s, tileOfMetres(q.gx), tileOfMetres(q.gz));
}

/**
 * Walks the banner toward (hx, hz): along the soldiers' path field (or straight), slower while
 * the men are behind their slots, never stopping. Turns the facing toward the march, and to the
 * order's facing once there. True when it has arrived.
 */
function marchBanner(s: SimState, q: Squad, men: Unit[], hx: number, hz: number, straight: boolean): boolean {
  const n = men.length;
  let lag = 0;
  for (const m of men) {
    const [px, pz] = slotPos(q, n, m.slot);
    lag += Math.sqrt((m.x - px) ** 2 + (m.z - pz) ** 2);
  }
  lag /= n;
  const dx = hx - q.ax;
  const dz = hz - q.az;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 0.05) {
    q.ax = hx;
    q.az = hz;
    if (q.ofx !== 0 || q.ofz !== 0) turnTo(q, q.ofx, q.ofz, 0.12);
    return true;
  }
  const k = Math.max(0.2, Math.min(1, 1.6 - lag / SQUAD.cohesion));
  const stepLen = marchSpeed(q) * 0.85 * DT * k * (ctx.pace.get(q.id) ?? 1) * paceIn(s);
  let tx = hx;
  let tz = hz;
  if (!straight && d > 3) {
    const from = tileIndex(tileOfMetres(q.ax), tileOfMetres(q.az));
    const goal = goalTile(s, q);
    if (from !== goal) {
      const nx = nextAt(tileField(s, goal, from), from);
      if (nx >= 0) {
        tx = ((nx % GRID) + 0.5) * TILE;
        tz = (Math.floor(nx / GRID) + 0.5) * TILE;
      }
    }
  }
  const ex = tx - q.ax;
  const ez = tz - q.az;
  const e = Math.sqrt(ex * ex + ez * ez);
  if (e > 1e-6) {
    const mv = Math.min(stepLen, e);
    q.ax = r4(q.ax + (ex / e) * mv);
    q.az = r4(q.az + (ez / e) * mv);
    if (e > 0.3) turnTo(q, ex / e, ez / e, 0.08);
  }
  return false;
}

/**
 * 7d: squads sent together arrive together. Each squad on a move in a group walks at the share of
 * its speed that brings it in when the group's slowest does: its time to go over the group's
 * longest (straight line over its speed). A squad left behind by its men (`k` in marchBanner)
 * makes that longest grow, so the others slow for it too.
 */
export function groupPace(squads: Squad[]): Map<number, number> {
  const out = new Map<number, number>();
  const longest = new Map<number, number>();
  const time = (q: Squad): number => Math.sqrt((q.gx - q.ax) ** 2 + (q.gz - q.az) ** 2) / marchSpeed(q);
  const marching = (q: Squad): boolean => q.group > 0 && q.order === 'move' && q.state !== 'broken' && q.state !== 'rally';
  for (const q of squads) if (marching(q)) longest.set(q.group, Math.max(longest.get(q.group) ?? 0, time(q)));
  for (const q of squads) {
    if (!marching(q)) continue;
    const t = longest.get(q.group)!;
    if (t > 1e-6) out.set(q.id, Math.max(0.15, time(q) / t));
  }
  return out;
}

/** Eases the facing toward (dx, dz) (a unit direction); no trig. */
function turnTo(q: Squad, dx: number, dz: number, k: number): void {
  let fx = q.fx + (dx - q.fx) * k;
  let fz = q.fz + (dz - q.fz) * k;
  let d = Math.sqrt(fx * fx + fz * fz);
  if (d < 1e-3) {
    // Turning right round: go via the right-hand side.
    fx = q.fx - q.fz * 0.2;
    fz = q.fz + q.fx * 0.2;
    d = Math.sqrt(fx * fx + fz * fz);
  }
  q.fx = r4(fx / d);
  q.fz = r4(fz / d);
}

// ---- The soldier's brain ----

/** Can a soldier walk straight from a to b (open tiles and gates only)? */
function soldierLine(s: SimState, ax: number, az: number, bx: number, bz: number): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const n = Math.ceil(Math.sqrt(dx * dx + dz * dz));
  for (let i = 1; i <= n; i++) {
    const t = tileIndex(tileOfMetres(ax + (dx * i) / n), tileOfMetres(az + (dz * i) / n));
    const id = s.grid[t]!;
    if (id && findBuilding(s, id)?.kind !== 'gate') return false;
  }
  return true;
}

/** Toward (x, z): straight when the way is clear, else along the squad's path field. 7m: onto a wall by its towers, and down again. */
function goTo(s: SimState, u: Unit, q: Squad, x: number, z: number): UnitInput {
  const goal = q.order === 'walls' && q.state !== 'broken' && mayGoUp(q.type) ? nodeAt(s, x, z) : -1;
  if (offGround(u)) return walkTop(s, u, goal, x, z);
  const way = goal >= 0 ? wayUp(s, goal, u.x, u.z) : null;
  if (!way) return groundTo(s, u, q, x, z);
  const [fx, fz] = [tileMid(way.foot), tileMid(way.foot, true)];
  if ((u.x - fx) ** 2 + (u.z - fz) ** 2 < 0.8 * 0.8) return goUp(s, u, way.high);
  return groundTo(s, u, q, fx, fz, way.foot);
}

const tileMid = (t: number, z = false): number => ((z ? Math.floor(t / GRID) : t % GRID) + 0.5) * TILE;

function groundTo(s: SimState, u: Unit, q: Squad, x: number, z: number, foot = -1): UnitInput {
  const dx = x - u.x;
  const dz = z - u.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 0.12) return IDLE;
  if (d < 16 && soldierLine(s, u.x, u.z, x, z)) {
    const k = d < 0.6 ? d / 0.6 : 1;
    return { mx: (dx / d) * k, mz: (dz / d) * k, attack: -1 };
  }
  const goal = foot >= 0 ? foot : q.state === 'broken' ? openNear(s, tileOfMetres(q.gx), tileOfMetres(q.gz)) : goalTile(s, q);
  const from = tileIndex(tileOfMetres(u.x), tileOfMetres(u.z));
  const nx = from === goal ? -1 : nextAt(tileField(s, goal, from), from);
  if (nx < 0) return { mx: dx / d, mz: dz / d, attack: -1 };
  const tx = ((nx % GRID) + 0.5 + u.ox * 0.5) * TILE;
  const tz = (Math.floor(nx / GRID) + 0.5 + u.oz * 0.5) * TILE;
  const ex = tx - u.x;
  const ez = tz - u.z;
  const e = Math.sqrt(ex * ex + ez * ez) || 1;
  return { mx: ex / e, mz: ez / e, attack: -1 };
}

function nearestFoe(x: number, z: number, r: number, foes: Unit[], sight?: SimState): Unit | null {
  let best: Unit | null = null;
  let bd = r * r;
  const night = sight ? isNight(sight.tick) : false;
  const short = sight ? (r * rangeIn(sight)) ** 2 : bd; // 9h: a storm
  for (const e of foes) {
    if (e.hp <= 0) continue;
    const d = (e.x - x) ** 2 + (e.z - z) ** 2;
    if (d > short && !inPlainSight(e)) continue;
    // 7i: an archer's arrows need to see their mark: at night only close by or in light.
    if (d < bd && (!night || canSee(sight!, x, z, e, true))) {
      bd = d;
      best = e;
    }
  }
  return best;
}

/** 7h: whom a squad fights: the town's soldiers for an enemy squad, else raiders, rams and enemy squads. */
const foesOf = (q: Squad, c: Ctx): Unit[] => (q.side ? c.soldiers : c.foes);

/** 9e: how much harder a squad's steel bites. */
const RUN_UP = Math.max(CAVALRY.runUp, CHARGE.knight.runUp, CHARGE.cavalry.runUp);
const edge = (q: Squad): number => (q.steel ? STEEL.damage : 1);

/** 7h: damage by who strikes whom (VS), and a rider's lance after a run-up. */
function blow(s: SimState, u: Unit, q: Squad, e: Unit): number {
  const struck = e.kind === 'soldier' ? ctx.squads.get(e.squad)?.type : e.role === 'rider' ? 'cavalry' : undefined;
  const horse = struck === 'cavalry';
  if (q.type === 'cavalry' || q.type === 'knight') {
    const run = u.timer;
    u.timer = 0;
    // 9v: told to charge, the first blow of each man after his run.
    const told = q.order === 'charge' ? CHARGE[q.type] : null;
    const braced = e.kind === 'soldier' && ctx.squads.get(e.squad)?.stance === 'brace';
    if (told && run >= told.runUp && !braced && (q.type === 'knight' || struck !== 'pike')) {
      shock(s, u, q, e);
      return told.blow * edge(q);
    }
    if (q.type === 'cavalry') {
      if (run >= CAVALRY.runUp && struck !== 'pike') return CAVALRY.charge * edge(q);
      const at = e.kind === 'soldier' ? ctx.squads.get(e.squad) : undefined;
      return SOLDIER.cavalry.damage * edge(q) * ((struck && VS.cavalry?.[struck]) ?? 1) * riddenShare(at);
    }
  }
  return SOLDIER[q.type].damage * edge(q) * ((struck && VS[q.type]?.[struck]) ?? 1) * stanceBlow(q, horse);
}

/** 9v: a charge strikes home: whoever stands about the man struck is thrown back and can't strike for a moment. */
function shock(s: SimState, u: Unit, q: Squad, e: Unit): void {
  if (q.clock === 0) q.clock = CHARGE.after;
  for (const o of foesOf(q, ctx)) {
    if (o.hp <= 0 || o.kind === 'ram' || offGround(o) || (o.x - e.x) ** 2 + (o.z - e.z) ** 2 > CHARGE.shock ** 2) continue;
    if (o.kind === 'soldier' && ctx.squads.get(o.squad)?.stance === 'brace') continue;
    o.attackCd = Math.max(o.attackCd, CHARGE.stun);
    const dx = o.x - u.x;
    const dz = o.z - u.z;
    const d = Math.sqrt(dx * dx + dz * dz) || 1;
    moveBy(s, o, (dx / d) * CHARGE.push, (dz / d) * CHARGE.push);
  }
}

function strike(u: Unit, e: Unit, dmg: number, cooldown: number): void {
  e.hp -= dmg;
  u.attackCd = cooldown;
}

/** A soldier's input for this tick. Melee blows land here; archers loose their arrows here. */
export function soldierBrain(s: SimState, u: Unit, px: number, pz: number): UnitInput {
  const q = ctx.squads.get(u.squad);
  if (!q) return IDLE;
  const def = SOLDIER[q.type];
  const men = ctx.men.get(q.id)!;
  const n = men.length;
  const horse = q.type === 'cavalry';
  const runs = horse || q.type === 'knight'; // 9v: for them `timer` is the run-up
  if (u.timer > 0 && !runs) u.timer--; // an archer's reload
  const foes = foesOf(q, ctx);
  // 8a: a blade reaches only the foes on the ground; up top he fights whoever has come up (below).
  const low = q.side ? foes : ctx.low;
  const pw = CROWD.push * 0.6;
  // 7h: riders trot in formation and gallop only at a foe.
  const pace = q.state === 'broken' ? 1 : (marchSpeed(q) / topSpeed(q)) * (q.stance === 'shields' ? 1.2 : 1); // a shield wall's men keep up with it
  const out = (i: UnitInput, k = pace): UnitInput => ({ mx: i.mx * k + px * pw, mz: i.mz * k + pz * pw, attack: -1 });

  if (q.state === 'broken') return out(goTo(s, u, q, q.gx + u.ox * 4, q.gz + u.oz * 4));

  const [sx, sz] = slotPos(q, n, u.slot);
  const free = q.out || ((q.order === 'attack' || q.order === 'charge') && !q.flanking) || (q.order === 'camp' && (q.ax - q.gx) ** 2 + (q.az - q.gz) ** 2 < (SQUAD.campR + 4) ** 2 && s.regions[q.target]?.camp === 'held' && foes.some((e) => e.camp === q.target && (e.x - q.ax) ** 2 + (e.z - q.az) ** 2 < (SQUAD.campR + 6) ** 2));

  // 8a: raiders on the wall walk, or a ladder against it.
  if (u.up && u.climbTo < 0 && !q.side) {
    const e = nearestFoe(u.x, u.z, SIEGE.top, ctx.high);
    if (e) {
      const d = Math.sqrt((e.x - u.x) ** 2 + (e.z - u.z) ** 2);
      if (d <= def.reach) {
        if (u.attackCd === 0) strike(u, e, blow(s, u, q, e), def.cooldown);
        return out(IDLE);
      }
      if (q.type !== 'archer') return out(toward(u, e.x, e.z));
    }
    const l = e ? null : ladderNear(s, u);
    if (l) return out(toward(u, l[0], l[1]));
  }

  if (q.type === 'archer') {
    // Keep out of melee: step away from a foe that comes too close (a dagger if cornered).
    // 7j: up top no raider can come at him, so he stands and shoots.
    const threat = offGround(u) ? null : nearestFoe(u.x, u.z, SQUAD.shy, low);
    if (threat) {
      const dx = u.x - threat.x;
      const dz = u.z - threat.z;
      const d = Math.sqrt(dx * dx + dz * dz) || 1;
      if (d <= def.reach && u.attackCd === 0) strike(u, threat, def.damage * edge(q), def.cooldown);
      return out({ mx: dx / d, mz: dz / d, attack: -1 });
    }
    if (q.stance === 'volley') {
      // 9v: only at the ring, all together.
      if (ctx.volley.has(q.id) && canLoose(s, q, u)) {
        looseVolley(s, q, u, edge(q));
        u.timer = def.reload;
      }
    } else if (u.timer === 0 && (onTop(u) || !offGround(u))) {
      // 7j: up top he shoots a third further.
      const range = def.range * (onTop(u) ? WALK.rangeUp : 1);
      const t = nearestFoe(u.x, u.z, range, foes, s);
      if (t) {
        s.arrows.push({ id: s.nextId++, x: u.x, y: 1.5 + heightOf(s, u), z: u.z, target: t.id, ttl: Math.ceil((range * 2) / TOWER.arrowSpeed / DT), dmg: def.arrow * edge(q) });
        u.timer = def.reload;
      }
    }
    return out(goTo(s, u, q, sx, sz));
  }

  // 7m: on a ladder or in a tower he only goes on.
  if (offGround(u) && !(u.up && onTop(u))) return goTo(s, u, q, sx, sz);

  // Melee: who to fight. On the wall they strike down over the parapet, a little further.
  const reach = def.reach + (q.order === 'walls' && q.posts.length ? SQUAD.overWall : 0);
  let foe: Unit | null = null;
  let chase = false;
  if (free) {
    foe = nearestFoe(u.x, u.z, SQUAD.chargeR, low);
    chase = true;
  } else if (q.order === 'gate' && q.state !== 'rally' && q.stance !== 'brace') {
    const g = nearestFoe(q.gx, q.gz, SQUAD.gateR, low);
    if (g) {
      foe = nearestFoe(u.x, u.z, SQUAD.gateR * 2, low.filter((e) => (e.x - q.gx) ** 2 + (e.z - q.gz) ** 2 <= SQUAD.gateR ** 2));
      chase = true;
    }
  } else {
    const front = rankOf(q, n, u.slot) === 0;
    const e = nearestFoe(u.x, u.z, front && q.stance !== 'brace' ? Math.max(SQUAD.engage, reach) : reach + (q.stance === 'brace' ? 0 : 0.2), low);
    // Front-rankers meet a foe near their slot; they don't chase it off.
    if (e && (!front || (e.x - sx) ** 2 + (e.z - sz) ** 2 <= (SQUAD.leash + def.reach) ** 2)) foe = e;
  }
  if (foe) {
    const dx = foe.x - u.x;
    const dz = foe.z - u.z;
    const d = Math.sqrt(dx * dx + dz * dz) || 1e-6;
    if (d <= reach) {
      if (u.attackCd === 0) strike(u, foe, blow(s, u, q, foe), def.cooldown);
      return out(IDLE);
    }
    if (chase) {
      if (runs) u.timer = Math.min(RUN_UP, u.timer + 1);
      return out(goTo(s, u, q, foe.x, foe.z), 1);
    }
    if (u.up) return out(goTo(s, u, q, sx, sz)); // 7m: up top he keeps to his post
    // Holding: step in, but no further than the leash from the slot.
    const nx = u.x + (dx / d) * 0.5;
    const nz = u.z + (dz / d) * 0.5;
    if ((nx - sx) ** 2 + (nz - sz) ** 2 <= SQUAD.leash ** 2) return out({ mx: dx / d, mz: dz / d, attack: -1 });
    return out(IDLE);
  }
  if (runs) u.timer = 0;
  return out(goTo(s, u, q, sx, sz));
}

// ---- Raiders against soldiers ----

/** Does anything stand between two points (any building; 8c: water, rock or a stronghold's stakes)? */
export function clearLine(s: SimState, ax: number, az: number, bx: number, bz: number): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const n = Math.ceil(Math.sqrt(dx * dx + dz * dz));
  const land = landBlocked(s);
  for (let i = 1; i < n; i++) {
    const t = tileIndex(tileOfMetres(ax + (dx * i) / n), tileOfMetres(az + (dz * i) / n));
    if (s.grid[t] || land[t]) return false;
  }
  return true;
}

/** The soldier a raider turns on: the nearest within RAIDER_VS_SOLDIER.aggro with nothing in between. */
export function raiderFoe(s: SimState, r: Unit, aggro: number = RAIDER_VS_SOLDIER.aggro): Unit | null {
  let best: Unit | null = null;
  let bd = aggro ** 2;
  if (r.climbTo >= 0 || r.tw >= 0) return null;
  for (const m of ctx.soldiers) {
    // 7j: up top (or on the ladder) a raider's sword can't reach him; 8a: unless he's up there too.
    if (m.hp <= 0 || !sameFloor(r, m)) continue;
    const d = (m.x - r.x) ** 2 + (m.z - r.z) ** 2;
    if (d < bd && (r.up || clearLine(s, r.x, r.z, m.x, m.z))) {
      bd = d;
      best = m;
    }
  }
  return best;
}

/** A raider fights a soldier: closes in and hits on its cooldown (no wind-up, unlike the general's fight). `hard`: × his damage (8c: a warlord's own men). */
export function raiderVsSoldier(r: Unit, m: Unit, px: number, pz: number, hard = 1): UnitInput {
  const dx = m.x - r.x;
  const dz = m.z - r.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  const w = CROWD.push;
  if (d <= RAIDER_MELEE.reach) {
    if (r.attackCd === 0) {
      m.hp -= RAIDERS[r.role || 'axe'].damage * hard;
      r.attackCd = RAIDER_MELEE.cooldown + RAIDER_MELEE.windup;
    }
    return { mx: px * w, mz: pz * w, attack: -1 };
  }
  return { mx: dx / d + px * w, mz: dz / d + pz * w, attack: -1 };
}

/** A bandit whose camp a soldier has come near: that soldier (to chase), or null. */
export function campSoldier(s: SimState, b: Unit): Unit | null {
  const reg = valleyFor(s.seed).regions[b.camp]!;
  const cx = (reg.hx + 0.5) * TILE;
  const cz = (reg.hy + 0.5) * TILE;
  const aggro = CAMP.aggro * TILE;
  const leash = CAMP.leash * TILE;
  if ((b.x - cx) ** 2 + (b.z - cz) ** 2 > leash * leash * 1.5) return null;
  let best: Unit | null = null;
  let bd = Infinity;
  for (const m of ctx.soldiers) {
    if (m.hp <= 0 || (m.x - cx) ** 2 + (m.z - cz) ** 2 > aggro * aggro) continue;
    const d = (m.x - b.x) ** 2 + (m.z - b.z) ** 2;
    if (d < bd) {
      bd = d;
      best = m;
    }
  }
  return best;
}
