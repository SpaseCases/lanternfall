// 33: the warlords in person: where each is, what he takes and gives, what his fall does to his band, and what the town can
// do with one the general put down: ransom, a truce, the dungeon and the way out of it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHIEF, DAY_TICKS, DUEL, GENERAL, GREAT_SIEGE_YEAR, GRID, LORD_IDS, PARLEY, TICK_HZ, TOWER, type LordId } from '../src/sim/config.ts';
import { chiefOf, leads, prisonerProblem } from '../src/sim/chiefs.ts';
import { stepArrows } from '../src/sim/combat.ts';
import { pastGuard } from '../src/sim/duel.ts';
import { GEN_IDLE, generalUnit, hurt } from '../src/sim/general.ts';
import { keepOf } from '../src/sim/grid.ts';
import { hashState } from '../src/sim/hash.ts';
import { migrate } from '../src/sim/migrate.ts';
import { clearDeposits } from '../src/sim/nodes.ts';
import { drawParley } from '../src/sim/parley.ts';
import { NO_RAIDS } from '../src/sim/raids.ts';
import { botCommands } from '../src/sim/bot.ts';
import { step } from '../src/sim/sim.ts';
import { addRaider, createState } from '../src/sim/state.ts';
import { claimStartPair } from '../src/sim/territory.ts';
import type { Command, GeneralInput, Raid, SimState, Unit, Warlord } from '../src/sim/types.ts';
import { lordOfRaid, nextPlan } from '../src/sim/warlords.ts';
import { campWords, prisonerLines } from '../src/ui/siegeWords.ts';

const run = (s: SimState, n: number): void => { for (let i = 0; i < n; i++) step(s); };
const body = (s: SimState, w: Warlord): Unit | undefined => s.units.find((u) => u.id === w.unit);
const said = (s: SimState, type: string): boolean => s.events.some((e) => e.type === type);
const men = (s: SimState, raid: Raid): Unit[] => s.units.filter((u) => u.raid === raid.id && u.kind === 'raider' && u.hp > 0);

/** A town in year 2 with a manor (or not), no raids of its own, and the first warlord. */
function town(grade = 2): { s: SimState; w: Warlord } {
  const s = createState(5);
  claimStartPair(s);
  s.nextRaid = NO_RAIDS;
  s.tick = 14 * DAY_TICKS;
  keepOf(s)!.grade = grade;
  run(s, CHIEF.look);
  return { s, w: s.warlords[0]! };
}
/** The same with his raid on the field. */
function raided(grade = 2, size = 12): { s: SimState; w: Warlord; raid: Raid } {
  const { s, w } = town(grade);
  step(s, [{ t: 'raid', size, lord: w.id }]);
  return { s, w, raid: s.raids.at(-1)! };
}
/** The general finishes him, or somebody else does. */
function fell(s: SimState, w: Warlord, general: boolean): void {
  const u = body(s, w)!;
  if (general) hurt(s, u, 1e4, 1);
  else u.hp = 0;
  step(s);
}
/** The raid is over: whoever is left is gone. */
function over(s: SimState, raid: Raid): void {
  for (const u of s.units) if (u.raid === raid.id) u.hp = 0;
  step(s);
  assert.ok(raid.done);
}
function held(grade = 2): { s: SimState; w: Warlord } {
  const o = raided(grade);
  fell(o.s, o.w, true);
  over(o.s, o.raid);
  return o;
}

test('each stands by his fire, over and above the men of his stronghold', () => {
  const { s } = town();
  for (const w of s.warlords) {
    const u = body(s, w)!;
    assert.deepEqual([w.at, u.camp, u.hp], ['home', w.region, CHIEF.hp]);
    assert.match(campWords(s, w.region), /is there/);
  }
});

test('he leads one raid a year, from the second on, with two guards, and is home again after it', () => {
  const { s, w, raid } = raided();
  assert.equal(w.at, 'raid');
  assert.equal(raid.men, 13, 'one more than without him');
  assert.equal(men(s, raid).length, 13);
  assert.equal(w.guards.length, CHIEF.guards);
  assert.equal(s.units.filter((u) => chiefOf(s, u) === w).length, 1);
  assert.equal(leads(s, w.id, 2), false);
  raid.leaving = true;
  for (const u of men(s, raid)) u.x = u.z = 1; // at the edge of the valley
  run(s, CHIEF.look + 1);
  assert.ok(raid.done);
  assert.deepEqual([w.at, body(s, w)!.camp], ['home', w.region]);
  step(s, [{ t: 'raid', size: 12, lord: w.id }]);
  assert.equal(s.raids.at(-1)!.men, 12, 'not twice a year');
  assert.equal(leads(s, w.id, 3), true);
  assert.equal(leads(s, s.warlords[1]!.id, 1), false, 'nor in the first year');
});

test('in the fight he keeps behind his men till half are down, and then goes in', () => {
  const { s, w, raid } = raided();
  const keep = keepOf(s)!;
  const off = (u: Unit): number => Math.hypot(u.x - keep.x * 2, u.z - keep.y * 2);
  const all = men(s, raid);
  const him = body(s, w)!;
  raid.phase = 'assault';
  raid.target = keep.id;
  raid.since = s.tick;
  raid.goals = [-1];
  run(s, 20 * TICK_HZ);
  const others = all.filter((u) => u !== him && !w.guards.includes(u.id) && u.hp > 0);
  assert.ok(off(him) > others.reduce((a, u) => a + off(u), 0) / others.length + CHIEF.behind / 2, 'behind them');
  const at = off(him);
  for (const u of others.slice(0, 7)) u.hp = 0;
  run(s, 10 * TICK_HZ);
  assert.ok(off(him) < at - 5, 'he comes on');
});

test('an arrow takes less from him than from his men, and a light blow does not stop him', () => {
  const { s, w, raid } = raided();
  const him = body(s, w)!;
  const other = men(s, raid).find((u) => u !== him && u.role === 'axe')!;
  for (const u of [him, other]) s.arrows.push({ id: s.nextId++, x: u.x, y: 1.2, z: u.z, target: u.id, ttl: 9, dmg: TOWER.damage });
  const had = [him.hp, other.hp];
  stepArrows(s);
  assert.ok(Math.abs(had[0]! - him.hp - TOWER.damage * CHIEF.shot) < 1e-9);
  assert.equal(had[1]! - other.hp, TOWER.damage);
  hurt(s, him, 5, 8);
  hurt(s, other, 5, 8);
  assert.ok(him.timer >= 0 && other.timer < 0);
});

test('down without the general: his men drag him off, part of the band runs, and he is laid up a season', () => {
  const { s, w, raid } = raided();
  const n = men(s, raid).length - 1;
  fell(s, w, false);
  assert.equal(w.at, 'hurt');
  assert.ok(said(s, 'lordDown') && !said(s, 'lordTaken'));
  assert.equal(men(s, raid).filter((u) => u.dest === -2).length, Math.floor(n * CHIEF.runs));
  assert.equal(raid.leaving, false, 'the rest fight on');
  assert.equal(s.stats.raidersKilled, 0);
  over(s, raid);
  assert.equal(leads(s, w.id, 3), false);
  s.tick += CHIEF.hurt;
  run(s, CHIEF.look + 1);
  assert.equal(body(s, w)!.camp, w.region);
});

test('the general puts him down: he is held, his turn is a small band of the wild, and he does not speak or parley', () => {
  const { s, w, raid } = raided();
  s.parley.truces.push({ lord: w.id, raids: 2, risk: 0 });
  fell(s, w, true);
  assert.deepEqual([w.at, w.dungeon], ['held', true]);
  assert.ok(said(s, 'lordTaken'));
  assert.equal(s.parley.truces.length, 0);
  assert.match(prisonerProblem(s, w.id)!, /until the raid is over/);
  step(s, [{ t: 'lordRansom', lord: w.id }]);
  assert.equal(w.at, 'held');
  const words = s.parley.words;
  over(s, raid);
  assert.equal(s.parley.words, words, 'no word from the dungeon');
  s.nextRaid = Array.from({ length: 30 }, (_, i) => i).find((i) => i > 3 && lordOfRaid(s, i)?.id === w.id && (s.nextRaid = i, !nextPlan(s).siege))!;
  assert.equal(nextPlan(s).lord, '');
  s.parley.met = [w.id];
  assert.equal(drawParley(s, 'truce') || drawParley(s, 'demand') || drawParley(s, 'threat'), false);
});

test('ransom: gold, and he is home; a truce: his next raids stay away', () => {
  const a = held();
  const gold = a.s.gold;
  step(a.s, [{ t: 'lordRansom', lord: a.w.id }]);
  assert.equal(a.s.gold - gold, CHIEF.gold);
  run(a.s, CHIEF.look);
  assert.equal(body(a.s, a.w)!.camp, a.w.region);
  assert.equal(a.w.angry, false);
  step(a.s, [{ t: 'lordRansom', lord: a.w.id }]);
  assert.equal(a.s.gold - gold, CHIEF.gold, 'once');
  const b = held();
  step(b.s, [{ t: 'lordFree', lord: b.w.id }]);
  assert.equal(b.w.at, 'home');
  assert.deepEqual(b.s.parley.truces.map((t) => [t.lord, t.raids]), [[b.w.id, PARLEY.raids]]);
});

test('held too long: signs from a season on, out within five to seven days, and his next raid is bigger, once', () => {
  const { s, w } = held();
  const days = (w.until - w.since) / DAY_TICKS;
  assert.ok(days >= 5 && days <= 7, `${days}`);
  assert.ok(!said(s, 'lordSign'));
  s.tick = w.since + CHIEF.sign;
  step(s);
  assert.equal(w.signs, 1);
  assert.match(prisonerLines(s, w).since, /for 3 days/);
  assert.match(prisonerLines(s, w).text, /scratches/);
  s.tick = w.until - CHIEF.last;
  step(s);
  assert.equal(w.signs, 2);
  assert.equal(s.events.filter((e) => e.type === 'lordSign').length, 2);
  s.tick = w.until;
  step(s);
  assert.ok(said(s, 'lordEscaped'));
  assert.deepEqual([w.at, w.angry], ['home', true]);
  s.nextRaid = Array.from({ length: 30 }, (_, i) => i).find((i) => { s.nextRaid = i; return i > 7 && nextPlan(s).lord === w.id; })!;
  const big = nextPlan(s).size;
  w.angry = false;
  assert.ok(big > nextPlan(s).size);
  w.angry = true;
  s.nextRaid = NO_RAIDS;
  step(s, [{ t: 'raid', size: 12, lord: w.id }]);
  assert.equal(w.angry, false);
});

test('without a manor he is only tied up for a day, and gets away without a grudge', () => {
  const { s, w } = held(1);
  assert.equal(w.dungeon, false);
  assert.equal(w.until - w.since, CHIEF.tied);
  s.tick = w.until;
  step(s);
  assert.deepEqual([w.at, w.angry, w.signs], ['home', false, 0]);
});

test('the Great Siege: he comes in the place of some of his men, and goes down like anywhere else; a held one\'s men come without him', () => {
  const { s, w } = held();
  step(s, [{ t: 'raid', size: 1, siege: GREAT_SIEGE_YEAR }]);
  const there = s.warlords.filter((o) => o.at === 'raid');
  assert.deepEqual(there, s.warlords.filter((o) => o !== w));
  for (const o of there) {
    const u = body(s, o)!;
    const h = s.raids.find((r) => r.id === u.raid)!.hosts.find((p) => p.lord === o.id)!;
    assert.ok(u.id >= h.from && u.id <= h.to, 'with his own men');
    assert.equal(o.guards.length, CHIEF.guards);
  }
  assert.ok(s.raids.some((r) => r.hosts.some((h) => h.lord === w.id)));
  fell(s, there[0]!, true);
  assert.equal(there[0]!.at, 'held');
  assert.ok(s.raids.filter((r) => !r.done).every((r) => !r.leaving));
});

test('his stronghold: put down there he is yours or laid up; its fall ends him wherever he is', () => {
  const end = (s: SimState, w: Warlord): void => {
    step(s, [{ t: 'clearCamp', region: w.region }]);
    run(s, CHIEF.look + 1);
    assert.ok(w.beaten);
    assert.equal(w.unit, -1);
    assert.ok(said(s, 'strongholdTaken'));
    assert.equal(s.regions[w.region]!.camp, 'cleared');
  };
  const a = town();
  end(a.s, a.w);
  assert.ok(!said(a.s, 'lordDown') && !said(a.s, 'lordTaken'), 'it falls with him');
  const b = town();
  fell(b.s, b.w, true);
  assert.deepEqual([b.w.at, b.s.regions[b.w.region]!.camp], ['held', 'held']);
  end(b.s, b.w);
  assert.ok(b.s.events.some((e) => /let out of your cells/.test(e.msg)));
  assert.match(prisonerProblem(b.s, b.w.id)!, /don't hold/);
  // Away with his band: his men at home are the last of it, and then he can die.
  const c = raided();
  step(c.s, [{ t: 'clearCamp', region: c.w.region }]);
  assert.ok(c.w.beaten && body(c.s, c.w));
  fell(c.s, c.w, true);
  assert.ok(c.s.events.some((e) => /is dead/.test(e.msg)));
  over(c.s, c.raid);
  run(c.s, CHIEF.look + 1);
  assert.equal(c.w.unit, -1);
});

test('he does not ride out as the last man of his stronghold', () => {
  const { s, w } = town();
  for (const u of s.units) if (u.camp === w.region && u.id !== w.unit) u.hp = 0;
  step(s);
  assert.equal(s.regions[w.region]!.camp, 'held');
  assert.equal(leads(s, w.id, 3), false);
});

test('the bot frees him at the first sign', () => {
  const { s, w } = held();
  const frees = (): boolean => botCommands(s).some((c: Command) => c.t === 'lordFree');
  assert.equal(frees(), false);
  w.signs = 1;
  assert.equal(frees(), true);
});

test('an older town gets its warlords, and the same seed gives the same game through a save', () => {
  const old = JSON.parse(JSON.stringify(createState(5)));
  old.version = 55;
  old.warlords = old.warlords.map((w: { id: LordId; region: number; beaten: boolean }) => ({ id: w.id, region: w.region, beaten: w.beaten }));
  const m = migrate(old);
  run(m, 2);
  assert.ok(m.warlords.every((w) => body(m, w)));
  const play = (save: boolean): string => {
    let { s } = raided();
    for (let i = 0; i < 60 * TICK_HZ; i++) {
      if (save && i === 700) s = migrate(JSON.parse(JSON.stringify(s)));
      if (i === 1000) hurt(s, body(s, s.warlords[0]!)!, 1e4, 1);
      step(s);
    }
    assert.equal(s.warlords[0]!.at, 'held');
    return hashState(s);
  };
  assert.equal(play(false), play(true));
});

// ---- 34: the duel ----

/** The general face to face with a warlord on foot, out in the open. */
function duel(id: LordId, d = 1.1): { s: SimState; w: Warlord; u: Unit; g: Unit } {
  const s = createState(5, { territory: false });
  s.nextRaid = NO_RAIDS;
  clearDeposits(s, 0, 0, GRID - 1, GRID - 1);
  step(s, [{ t: 'general', on: true }]);
  const g = generalUnit(s)!;
  [g.x, g.z] = [60, 60];
  const w: Warlord = { ...structuredClone(town().w), id, at: 'raid', guards: [], unit: -1 };
  s.warlords = [w];
  const u = addRaider(s, 60, 60 + d, CHIEF.hp, -1);
  w.unit = u.id;
  return { s, w, u, g };
}
const face = { ...GEN_IDLE, fz: 1 };
/** He starts this blow now; the general does as told until it has landed. */
function blow(o: ReturnType<typeof duel>, kind: 'quick' | 'heavy', input: (left: number) => GeneralInput): void {
  o.w.blow = kind;
  o.w.ax = o.w.az = 0;
  o.u.timer = DUEL.lords[o.w.id][kind].windup;
  while (o.u.timer > 0) step(o.s, [{ t: 'gen', input: input(o.u.timer) }]);
}

test('a shield stops his quick blow, and only the Torchman burns past it', () => {
  for (const id of LORD_IDS) {
    const o = duel(id);
    blow(o, 'quick', () => ({ ...face, block: true }));
    const lost = GENERAL.hp - o.g.hp;
    assert.ok(id === 'torch' ? lost > 0 && lost < 10 : lost === 0, `${id}: ${lost}`);
    assert.equal(o.s.general.stagger, 0);
  }
});

test('his heavy blow breaks a guard, and leaves him open when it is stepped round', () => {
  for (const id of LORD_IDS) {
    const o = duel(id);
    blow(o, 'heavy', () => ({ ...face, block: true }));
    assert.ok(o.g.hp < GENERAL.hp, `${id} hits through a shield`);
    assert.ok(o.s.general.stagger > 0);
    assert.ok(o.w.open <= o.s.tick, 'a blow that lands leaves him no opening');
    const p = duel(id);
    blow(p, 'heavy', (left) => (left < DUEL.lock ? { ...face, mx: 1, sprint: true } : face));
    assert.equal(p.g.hp, GENERAL.hp, `${id} strikes where he was`);
    assert.ok(p.w.open > p.s.tick);
    const before = p.u.hp;
    hurt(p.s, p.u, 10, 1);
    assert.equal(before - p.u.hp, 10 * DUEL.bare);
  }
});

test('his guard stops most of a blade, until he has struck', () => {
  const { s, w, u } = duel('hammer');
  assert.equal(pastGuard(s, u), DUEL.parry);
  u.attackCd = DUEL.lords.hammer.cooldown;
  assert.equal(pastGuard(s, u), 1);
  u.attackCd = 0;
  w.open = s.tick + 10;
  assert.equal(pastGuard(s, u), 1);
});

test('no heavy blow comes first, and one always comes in the end', () => {
  const { s, w, g } = duel('widow');
  const blows: string[] = [];
  let was = 0;
  for (let i = 0; i < 40 * TICK_HZ; i++) {
    g.hp = GENERAL.hp;
    step(s, [{ t: 'gen', input: face }]);
    const u = body(s, w)!;
    if (u.timer > was) blows.push(w.blow);
    was = u.timer;
  }
  assert.equal(blows[0], 'quick');
  const runs = blows.join(' ').split('heavy').map((r) => r.trim().split(' ').filter(Boolean).length);
  assert.ok(runs.length > 3 && runs.every((n) => n <= DUEL.most) && runs.slice(0, -1).every((n) => n > 0), blows.join(' '));
});

test('the Red Rider leads his raid mounted, is thrown at half his health, and stands on foot at home', () => {
  let s!: SimState, w: Warlord | undefined;
  for (let seed = 1; !w; seed++) {
    s = createState(seed);
    w = s.warlords.find((o) => o.id === 'rider');
  }
  claimStartPair(s);
  s.nextRaid = NO_RAIDS;
  s.tick = 14 * DAY_TICKS;
  run(s, CHIEF.look);
  assert.equal(body(s, w)!.role, 'axe');
  step(s, [{ t: 'raid', size: 12, lord: 'rider' }]);
  const u = body(s, w)!;
  assert.equal(u.role, 'rider');
  u.hp = CHIEF.hp * DUEL.thrown + 1;
  step(s);
  assert.equal(u.role, 'rider');
  u.hp -= 2;
  step(s);
  assert.equal(u.role, 'axe');
  assert.ok(u.timer < 0 && said(s, 'lordThrown'));
  assert.equal(chiefOf(s, u), w);
});
