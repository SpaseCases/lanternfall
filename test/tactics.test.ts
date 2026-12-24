// 9v: squad tactics: who can do what, how long each lasts, and what each does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BRACE, CHARGE, SHIELDS, SOLDIER, SQUAD_TYPES, TACTICS, TICK_HZ, VOLLEY, type Tactic } from '../src/sim/config.ts';
import { botCommands } from '../src/sim/bot.ts';
import { hashState } from '../src/sim/hash.ts';
import { step } from '../src/sim/sim.ts';
import { looseVolley, shotShare } from '../src/sim/tactics.ts';
import { siegeTown } from '../src/sim/town.ts';
import type { SimState, Squad } from '../src/sim/types.ts';
import { field, keepCentre, menOf, roleBand, squadOut, tacticFight } from '../tools/squad-check.ts';

const run = (s: SimState, n: number): void => {
  for (let i = 0; i < n; i++) step(s);
};
const tell = (s: SimState, q: Squad, order: Tactic | 'hold' | 'move' | 'attack' | 'gate' | 'walls', x = q.ax, z = q.az - 20): void => step(s, [{ t: 'order', squad: q.id, order, x, z }]);
const taken = (q: Squad, t: Tactic): boolean => (t === 'charge' ? q.order === 'charge' : q.stance === t);

test('no squad takes a tactic its men cannot do, and each takes its own', () => {
  for (const type of SQUAD_TYPES)
    for (const t of ['shields', 'volley', 'charge', 'brace'] as const) {
      const s = field(1);
      const [kx, kz] = keepCentre(s);
      const q = squadOut(s, type, 8, kx, kz - 30);
      roleBand(s, 'axe', 4, kx, kz - 52, 1.6, true);
      tell(s, q, t);
      assert.equal(taken(q, t), TACTICS[type].includes(t), `${type} ${t}`);
      assert.equal(s.events.some((e) => e.type === 'denied'), !TACTICS[type].includes(t));
    }
});

test('a tactic lasts until the next order; a shield wall marches, slowly', () => {
  const s = field(2);
  const [kx, kz] = keepCentre(s);
  const q = squadOut(s, 'knight', 8, kx, kz - 30);
  const free = squadOut(s, 'knight', 8, kx + 30, kz - 30);
  tell(s, q, 'shields');
  run(s, 20 * TICK_HZ);
  assert.equal(q.stance, 'shields', 'with nobody near it stays on');
  tell(s, q, 'move', q.ax, q.az - 40);
  tell(s, free, 'move', free.ax, free.az - 40);
  run(s, 12 * TICK_HZ);
  assert.equal(q.stance, 'shields');
  const [slow, fast] = [kz - 30 - q.az, kz - 30 - free.az];
  assert.ok(slow > 4 && slow < fast * (SHIELDS.pace + 0.15), `${slow} m behind shields, ${fast} without`);
  for (const next of ['hold', 'attack'] as const) {
    tell(s, q, 'shields');
    assert.equal(q.stance, 'shields');
    tell(s, q, next);
    assert.equal(q.stance, '', `${next} ends it`);
  }
  const p = squadOut(s, 'pike', 8, kx - 30, kz - 30);
  tell(s, p, 'brace');
  tell(s, p, 'move');
  assert.equal(p.stance, '', 'braced men who march are not braced');
});

test('a shield wall stops shots from the front, not from behind', () => {
  const s = field(3);
  const [kx, kz] = keepCentre(s);
  const q = squadOut(s, 'knight', 8, kx, kz - 30, 0, -1);
  const m = menOf(s, q)[0]!;
  assert.equal(shotShare(s, m, 0, 1), 1);
  tell(s, q, 'shields');
  assert.equal(shotShare(s, m, 0, 1), SHIELDS.shot, 'flying at their faces');
  assert.equal(shotShare(s, m, 0, -1), 1, 'in the back');
  assert.equal(shotShare(s, m, 1, 0), 1, 'from the side');
});

test('pikemen standing still brace by themselves for horsemen, and stop when they are gone', () => {
  const s = field(4);
  const [kx, kz] = keepCentre(s);
  const q = squadOut(s, 'pike', 12, kx, kz - 30, 0, -1);
  const axes = roleBand(s, 'axe', 4, kx, kz - 60);
  run(s, 6 * TICK_HZ);
  assert.equal(q.stance, '', 'not for men on foot');
  for (const u of axes) u.hp = 0;
  run(s, 1);
  const horse = roleBand(s, 'rider', 6, kx, kz - 75);
  let braced = false;
  const stance = (): string => q.stance; // read afresh each time
  for (let i = 0; i < 12 * TICK_HZ; i++) {
    step(s);
    if (stance() === 'brace') braced = q.own;
  }
  assert.ok(braced, 'braced by themselves');
  for (const u of horse) u.hp = 0;
  run(s, TICK_HZ);
  assert.equal(stance(), '');
  tell(s, q, 'brace');
  run(s, 5 * TICK_HZ);
  assert.equal(stance(), 'brace', 'told to, they stay braced');
  assert.equal(q.own, false);
});

test('braced pikemen hold their places; unbraced ones step in', () => {
  const s = field(5);
  const [kx, kz] = keepCentre(s);
  const q = squadOut(s, 'pike', 8, kx, kz - 30, 0, -1);
  tell(s, q, 'brace');
  run(s, 2 * TICK_HZ);
  const at = menOf(s, q).map((m) => [m.x, m.z]);
  roleBand(s, 'axe', 6, kx, kz - 34.5, 1.6, true);
  run(s, TICK_HZ);
  menOf(s, q).forEach((m, i) => assert.ok(Math.hypot(m.x - at[i]![0]!, m.z - at[i]![1]!) < 0.8, 'still in his place'));
});

test('a volley comes down inside its ring, all of it at once, and stops when nobody is there', () => {
  const s = field(6);
  const [kx, kz] = keepCentre(s);
  const q = squadOut(s, 'archer', 10, kx, kz - 30, 0, -1);
  const foes = roleBand(s, 'axe', 9, kx, kz - 50, 1.2, true);
  for (const u of foes) u.hp = 1e6;
  tell(s, q, 'volley', kx, kz - 50);
  let most = 0;
  for (let i = 0; i < 10 * TICK_HZ; i++) {
    const had = new Set(s.arrows.map((a) => a.id));
    step(s);
    const fresh = s.arrows.filter((a) => !had.has(a.id));
    most = Math.max(most, fresh.length);
    for (const a of fresh) {
      assert.equal(a.by, 'volley');
      assert.ok(Math.hypot(a.tx! - kx, a.tz! - (kz - 50)) <= VOLLEY.r + 1e-6);
      assert.ok(a.vy! > 0, 'it goes up first');
    }
  }
  assert.equal(most, 10, 'all ten in one tick');
  assert.ok(foes.some((u) => u.hp < 1e6), 'some hit');
  for (const u of foes) u.x += 12;
  run(s, 3 * TICK_HZ);
  assert.equal(s.arrows.length, 0, 'the ring is empty: they wait, though raiders stand near it');
});

test('a volley arrow lands where it was sent, at the height of the ground', () => {
  const s = field(7);
  const [kx, kz] = keepCentre(s);
  const q = squadOut(s, 'archer', 6, kx, kz - 30, 0, -1);
  [q.aimX, q.aimZ] = [kx, kz - 52];
  looseVolley(s, q, menOf(s, q)[0]!, 1);
  const a = s.arrows[0]!;
  let top = 0;
  while (s.arrows.includes(a)) {
    step(s);
    top = Math.max(top, a.y);
  }
  assert.ok(Math.hypot(a.x - a.tx!, a.z - a.tz!) < 1e-6 && Math.abs(a.y) < 1e-6, `down at ${a.x}, ${a.y}, ${a.z}`);
  assert.ok(top > 2.5, `it arches: ${top} m`);
});

test('archers told to volley far off walk into range first; from a wall they are refused what they cannot reach', () => {
  const s = field(8);
  const [kx, kz] = keepCentre(s);
  const q = squadOut(s, 'archer', 8, kx, kz - 30, 0, -1);
  tell(s, q, 'volley', kx, kz - 80);
  assert.equal(q.order, 'move');
  run(s, 25 * TICK_HZ);
  assert.equal(q.order, 'hold');
  assert.equal(q.stance, 'volley');
  assert.ok(q.az - (kz - 80) <= VOLLEY.range, 'in range');
  const w = siegeTown('closed', 3);
  const k = keepCentre(w);
  const up = squadOut(w, 'archer', 8, k[0], k[1] - 12, 0, -1);
  const wall = w.buildings.find((b) => b.kind === 'wall')!;
  tell(w, up, 'walls', wall.x * 2 + 1, wall.y * 2 + 1);
  assert.equal(up.order, 'walls');
  tell(w, up, 'volley', up.ax + 60, up.az);
  assert.ok(w.events.some((e) => e.type === 'denied' && /wall/.test(e.msg)));
  tell(w, up, 'volley', up.ax + 10, up.az);
  assert.equal(up.order, 'walls', 'they keep their posts');
  assert.equal(up.stance, 'volley');
});

test('a charge runs in, strikes once each, throws them back, then fights on', () => {
  const s = field(9);
  const [kx, kz] = keepCentre(s);
  const q = squadOut(s, 'knight', 8, kx, kz - 30, 0, -1);
  const foes = roleBand(s, 'axe', 9, kx, kz - 50, 1.4, true);
  for (const u of foes) u.hp = 1000;
  tell(s, q, 'charge', kx, kz - 50);
  let fastest = 0;
  let thrown = false;
  for (let i = 0; i < 12 * TICK_HZ; i++) {
    const was = new Map(menOf(s, q).map((m) => [m.id, [m.x, m.z]]));
    step(s);
    for (const m of menOf(s, q)) fastest = Math.max(fastest, Math.hypot(m.x - was.get(m.id)![0]!, m.z - was.get(m.id)![1]!) * TICK_HZ);
    if (foes.some((u) => u.attackCd > 0)) thrown = true;
  }
  assert.ok(fastest > SOLDIER.knight.speed * 1.4 && fastest <= CHARGE.knight.speed + 0.01, `ran at ${fastest}`);
  assert.ok(thrown, 'the ones they struck cannot strike back at once');
  assert.equal(q.order, 'attack', 'then an ordinary fight');
});

test('what each tactic costs: braced pikes and locked shields do worse against axes', () => {
  const hurt = (type: 'pike' | 'knight', order: 'brace' | 'shields' | 'hold'): number => [1, 2, 3].reduce((n, k) => n + tacticFight(k, type, 12, order, 'axe', 12, 25).hurt, 0);
  assert.ok(hurt('pike', 'brace') > hurt('pike', 'hold'));
  assert.ok(hurt('knight', 'shields') > hurt('knight', 'hold'));
  assert.ok(BRACE.foot < 1 && SHIELDS.damage < 1);
});

test('the bot uses all four, and the same fight twice ends the same', () => {
  const play = (): { hash: string; used: Set<string> } => {
    const s = field(10);
    const [kx, kz] = keepCentre(s);
    const used = new Set<string>();
    s.nextRaid = 9e4; // the bot only musters where raids come
    const squads = [squadOut(s, 'archer', 10, kx, kz - 14), squadOut(s, 'pike', 10, kx - 14, kz - 16), squadOut(s, 'knight', 10, kx + 14, kz - 16), squadOut(s, 'cavalry', 8, kx + 24, kz - 10)];
    roleBand(s, 'axe', 14, kx, kz - 38, 1.2);
    roleBand(s, 'bow', 6, kx + 14, kz - 42);
    roleBand(s, 'rider', 8, kx - 14, kz - 36);
    for (let i = 0; i < 40 * TICK_HZ; i++) {
      step(s, i % 10 ? [] : botCommands(s).filter((c) => c.t === 'order'));
      for (const q of squads) {
        if (q.stance) used.add(q.stance);
        if (q.order === 'charge') used.add('charge');
      }
    }
    return { hash: hashState(s), used };
  };
  const a = play();
  assert.deepEqual([...a.used].sort(), ['brace', 'charge', 'shields', 'volley']);
  assert.equal(play().hash, a.hash);
});
