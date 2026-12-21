// 7d order tests: lines drawn for several squads. The dots shown while dragging are where the men
// end up; squads sent together arrive together; archers stay where they're put; v13 saves load.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formation, groupPace } from '../src/sim/army.ts';
import { SIM_VERSION, SOLDIER, TICK_HZ, TILE } from '../src/sim/config.ts';
import { tileIndex, tileOfMetres } from '../src/sim/grid.ts';
import { OUTER_RING, siegeTown } from '../src/sim/town.ts';
import { migrate } from '../src/sim/migrate.ts';
import { createState } from '../src/sim/state.ts';
import { step } from '../src/sim/sim.ts';
import type { SimState, Squad } from '../src/sim/types.ts';
import { layLine, lineCommands, lineDots, lineSquad, MIN_LINE } from '../src/game/lineOrder.ts';
import { field, keepCentre, menOf, squadOut } from '../tools/squad-check.ts';

const live = (s: SimState, q: Squad) => menOf(s, q).filter((u) => u.hp > 0);

/** Three squads out on the field at different distances from a line east of the keep. */
function three(seed: number): { s: SimState; qs: Squad[]; a: [number, number]; b: [number, number] } {
  const s = field(seed);
  const [kx, kz] = keepCentre(s);
  const qs = [
    squadOut(s, 'spear', 12, kx + 14, kz - 12, 1, 0),
    squadOut(s, 'archer', 8, kx + 10, kz + 6, 1, 0),
    squadOut(s, 'sword', 10, kx - 8, kz + 22, 1, 0),
  ];
  for (let i = 0; i < 3 * TICK_HZ; i++) step(s); // let them form up
  return { s, qs, a: [kx + 44, kz - 16], b: [kx + 44, kz + 20] };
}

/** A building a soldier can't stand on (a gate he can), as main.ts's blockedAt. */
const blocked = (s: SimState) => (x: number, z: number): boolean => {
  const id = s.grid[tileIndex(tileOfMetres(x), tileOfMetres(z))]!;
  return !!id && s.buildings.find((b) => b.id === id)?.kind !== 'gate';
};

function place(s: SimState, qs: Squad[], a: [number, number], b: [number, number] | null) {
  const places = layLine(qs.map((q) => lineSquad(q, live(s, q).length)), a, b, blocked(s));
  return { places, dots: lineDots(places), cmds: lineCommands(places) };
}

test('7d formation: a drawn width sets men abreast, never past the ranks a type may have', () => {
  assert.deepEqual(formation('spear', 12, 12), { ranks: 1, cols: 12 });
  assert.deepEqual(formation('spear', 12, 5), { ranks: 3, cols: 5 });
  assert.deepEqual(formation('spear', 12, 2), { ranks: 3, cols: 4 }, 'spears go three deep at most');
  assert.deepEqual(formation('archer', 10, 2), { ranks: 2, cols: 5 }, 'archers two deep at most');
  assert.deepEqual(formation('sword', 8, 40), { ranks: 1, cols: 8 });
  assert.deepEqual(formation('spear', 12, 0), formation('spear', 12), 'no width: as before');
});

test('7d line: squads side by side on the line, in the order they stand, facing away from where they came from', () => {
  const { s, qs, a, b } = three(1);
  const { places } = place(s, qs, a, b);
  assert.equal(places.length, 3);
  // The line runs north to south (+z); they stand west of it, so they face east (+x).
  for (const p of places) {
    assert.ok(p.fx > 0.99, `facing ${p.fx},${p.fz}`);
    assert.ok(Math.abs(p.x - a[0]) < 1e-6, 'front ranks on the line');
  }
  // Ordered along the line by where they stand: spear (north), archer, sword (south).
  assert.deepEqual(places.map((p) => p.squad), [qs[0]!.id, qs[1]!.id, qs[2]!.id]);
  for (let i = 1; i < 3; i++) assert.ok(places[i]!.z > places[i - 1]!.z);
  // The squads fill the line and no more: first man to last within its length.
  const ends = places.flatMap((p) => [p.z - ((p.cols - 1) * SOLDIER[p.type].gap) / 2, p.z + ((p.cols - 1) * SOLDIER[p.type].gap) / 2]);
  const used = Math.max(...ends) - Math.min(...ends);
  assert.ok(used <= b[1] - a[1] + 1e-6 && used > b[1] - a[1] - 6, `used ${used.toFixed(1)} of ${b[1] - a[1]} m`);
  // A longer line: wide and shallow.
  const long = layLine(qs.map((q) => lineSquad(q, live(s, q).length)), [a[0], a[1] - 15], [b[0], b[1] + 15]);
  assert.ok(long.every((p) => formation(p.type, p.n, p.cols).ranks === 1), long.map((p) => p.cols).join(','));
  // A short drag is a click: widths kept.
  const click = layLine(qs.map((q) => lineSquad(q, live(s, q).length)), a, [a[0], a[1] + MIN_LINE / 2]);
  assert.deepEqual(click.map((p) => p.cols), qs.map((q) => formation(q.type, live(s, q).length).cols));
});

test('7d line: every dot is where a man ends up, and squads sent together arrive together', () => {
  for (const seed of [1, 2, 3]) {
    const { s, qs, a, b } = three(seed);
    const { places, dots, cmds } = place(s, qs, a, b);
    const arrived = new Map<number, number>();
    step(s, cmds);
    for (let t = 0; t < 90 * TICK_HZ && arrived.size < 3; t++) {
      step(s);
      for (const q of qs) if (q.order === 'hold' && !arrived.has(q.id)) arrived.set(q.id, s.tick);
    }
    assert.equal(arrived.size, 3, `seed ${seed}: all arrive`);
    const ticks = [...arrived.values()];
    const spread = (Math.max(...ticks) - Math.min(...ticks)) / TICK_HZ;
    assert.ok(spread <= 2, `seed ${seed}: arrived ${spread.toFixed(1)} s apart`);
    for (let t = 0; t < 8 * TICK_HZ; t++) step(s); // turn and settle
    // Dot k of a squad is slot k's place.
    let off = 0;
    let worst = 0;
    for (const p of places) {
      const q = qs.find((o) => o.id === p.squad)!;
      assert.equal(q.order, 'hold', `${q.name} stays put (archers too)`);
      for (const m of live(s, q)) worst = Math.max(worst, Math.hypot(m.x - dots[(off + m.slot) * 2]!, m.z - dots[(off + m.slot) * 2 + 1]!));
      off += p.n;
    }
    assert.ok(worst < 0.6, `seed ${seed}: worst man ${worst.toFixed(2)} m from his dot`);
  }
});

test('7d line: sent one by one (no group), the near squad gets there long before the far one', () => {
  const { s, qs, a, b } = three(1);
  const { cmds } = place(s, qs, a, b);
  const arrived = new Map<number, number>();
  step(s, cmds.map((c) => ({ ...c, group: 0 })));
  for (let t = 0; t < 90 * TICK_HZ && arrived.size < 3; t++) {
    step(s);
    for (const q of qs) if (q.order === 'hold' && !arrived.has(q.id)) arrived.set(q.id, s.tick);
  }
  const ticks = [...arrived.values()];
  assert.ok((Math.max(...ticks) - Math.min(...ticks)) / TICK_HZ > 5);
});

test('7d group pace: the far squad walks at full speed, the near one at its share; a new group under the same lead drops the old members', () => {
  const { s, qs, a, b } = three(1);
  const { cmds } = place(s, qs, a, b);
  step(s, cmds);
  const pace = groupPace(s.squads);
  const vals = qs.map((q) => pace.get(q.id)!);
  assert.ok(Math.abs(Math.max(...vals) - 1) < 1e-9);
  assert.ok(Math.min(...vals) < 0.9);
  // The lead is sent again with only the archers: the swords leave the group.
  const lead = cmds[0]!;
  const second = cmds.find((c) => c.t === 'order' && c.squad === qs[1]!.id)!;
  step(s, [lead, second]);
  const sword = qs[2]!;
  assert.equal(sword.group, 0);
});

test('7d: a v13 save loads with plain squads', () => {
  const { s } = three(1);
  const old = JSON.parse(JSON.stringify(s));
  old.version = 13;
  for (const q of old.squads) { delete q.cols; delete q.group; delete q.placed; }
  const m = migrate(old);
  assert.equal(m.version, SIM_VERSION);
  assert.ok(m.squads.every((q) => q.cols === 0 && q.group === 0 && q.placed === false));
  assert.equal(createState(1).version, SIM_VERSION);
});

test('7d line behind a wall (the owner playtest): squads inside a ring face the wall, arrive together, stand on their dots, no dot on a wall; drawn on the wall, it steps back inside', () => {
  for (const [seed, inset] of [[1, 3], [2, 3], [1, -1], [2, -1]] as const) {
    const s = siegeTown('closed', seed);
    const o = OUTER_RING.closed;
    const [kx, kz] = keepCentre(s);
    const qs = [
      squadOut(s, 'spear', 12, kx - 2, kz - 10, 0, -1),
      squadOut(s, 'archer', 8, kx - 10, kz + 6, 0, 1),
      squadOut(s, 'sword', 10, kx - 6, kz + 11, 0, 1), // west and south of the keep: its way bends round it
    ];
    for (let i = 0; i < 3 * TICK_HZ; i++) step(s);
    const wallX = o.max * TILE; // the east wall's inner face (metres)
    const a: [number, number] = [wallX - inset, (o.min + 2) * TILE];
    const b: [number, number] = [wallX - inset, (o.max - 1) * TILE];
    const { places, dots, cmds } = place(s, qs, a, b);
    for (const p of places) assert.ok(p.fx > 0.99, `seed ${seed}: faces the wall (${p.fx}, ${p.fz})`);
    for (let k = 0; k < dots.length; k += 2) {
      const id = s.grid[tileIndex(tileOfMetres(dots[k]!), tileOfMetres(dots[k + 1]!))]!;
      assert.ok(!id, `seed ${seed} inset ${inset}: dot ${k / 2} on a building`);
      assert.ok(dots[k]! < wallX, 'inside the ring');
    }
    const arrived = new Map<number, number>();
    step(s, cmds);
    for (let t = 0; t < 90 * TICK_HZ && arrived.size < 3; t++) {
      step(s);
      for (const q of qs) if (q.order === 'hold' && !arrived.has(q.id)) arrived.set(q.id, s.tick);
    }
    assert.equal(arrived.size, 3, `seed ${seed}: all arrive`);
    const ticks = [...arrived.values()];
    const spread = (Math.max(...ticks) - Math.min(...ticks)) / TICK_HZ;
    assert.ok(spread <= 2, `seed ${seed}: arrived ${spread.toFixed(1)} s apart`);
    for (let t = 0; t < 8 * TICK_HZ; t++) step(s);
    let off = 0;
    let worst = 0;
    for (const p of places) {
      const q = qs.find((x) => x.id === p.squad)!;
      for (const m of live(s, q)) worst = Math.max(worst, Math.hypot(m.x - dots[(off + m.slot) * 2]!, m.z - dots[(off + m.slot) * 2 + 1]!));
      off += p.n;
    }
    assert.ok(worst < 0.6, `seed ${seed}: worst man ${worst.toFixed(2)} m from his dot`);
  }
});
