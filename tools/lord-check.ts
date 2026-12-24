// 8c's check: each warlord's band against four towns, each badly built in one way, and against the same
// towns with that one fault put right. Putting it right should spare a town the most harm from the lord
// it was weak against: find out who's coming, prepare for him.
// Usage: node tools/lord-check.ts [seeds=4] [size=26] [--town=thatch,dark,gate,open] [--verbose]
// Runs a process for each town, bad and mended (up to 8 at once; about a minute).
//
//   thatch  houses side by side against the wall; mended: the same houses with gaps between (the Torchman)
//   dark    no light, one stretch of wall a run-down palisade; mended: sound, with braziers (the Grey Widow)
//   gate    nothing on the walls that reaches an engine; mended: engine towers, manned (the Hammer)
//   open    farms and houses outside the ring, unguarded; mended: pikemen by each, sent at whoever comes near (the Red Rider)
//
// Harm: a point for each building lost (part of one for damage; walls a tenth), one for each villager
// killed, ten for the main building. 9l: some towers have their archers, and the open town has the same 40
// pikemen mended or not (standing at the keep), or mending would spare it from everybody. Bands come at their own hour: the Grey Widow by night, the rest by day.

import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DAY_TICKS, DAYS_PER_SEASON, GRID, LORD_IDS, TICK_HZ, TILE, type BuildableKind, type LordId } from '../src/sim/config.ts';
import { isNight } from '../src/sim/clock.ts';
import { finishAll } from '../src/sim/economy.ts';
import { clearDeposits, clearTrees } from '../src/sim/nodes.ts';
import { step } from '../src/sim/sim.ts';
import { addBuilding, addVillager } from '../src/sim/state.ts';
import { RING, testTown } from '../src/sim/town.ts';
import type { Command, SimState } from '../src/sim/types.ts';
import { maxHp } from '../src/sim/walls.ts';

const { min, max } = RING;
const MID = Math.floor((min + max) / 2);

const TOWNS = ['thatch', 'dark', 'gate', 'open'] as const;
type Town = (typeof TOWNS)[number];
/** 9l: how many of its towers archers hold (villagers crew the rest): few enough that the lord it's weak against still hurts it. */
const GARRISON: Record<Town, number> = { thatch: 4, dark: 4, gate: 1, open: 2 };
const PREY_OF: Record<Town, LordId> = { thatch: 'torch', dark: 'widow', gate: 'hammer', open: 'rider' };

export function build(town: Town, seed: number, mended = false): SimState {
  const s = testTown(seed);
  s.nextRaid = 1e6;
  s.tick += 2 * 4 * DAYS_PER_SEASON * DAY_TICKS; // year 3: the Hammer has his catapult
  s.wood = s.stone = s.veg = 5000;
  s.iron = 500;
  clearDeposits(s, min - 20, min - 20, max + 20, max + 20);
  clearTrees(s, min - 20, min - 20, max + 20, max + 20);
  const add = (kind: BuildableKind, x: number, y: number): void => void addBuilding(s, kind, x, y, true);
  const stone = (keep: (x: number, y: number) => boolean): void => {
    const up = s.buildings.filter((b) => b.kind === 'wall' && !keep(b.x, b.y));
    step(s, up.map((b): Command => ({ t: 'upgrade', x: b.x, y: b.y })));
    finishAll(s);
  };
  const light = (): void => step(s, s.buildings.filter((b, i) => b.kind === 'wall' && i % 4 === 0).map((b): Command => ({ t: 'torch', x: b.x, y: b.y, on: true })));
  if (town === 'thatch') {
    stone(() => false);
    if (mended) spread(s, 10);
    else for (let k = 0; k < 5; k++) add('house', min + 5 + k * 2, min + 1), add('house', min + 5 + k * 2, max - 2);
    light();
  } else if (town === 'dark') {
    const weak = (x: number, y: number): boolean => x === min && Math.abs(y - MID) <= 2;
    stone(mended ? () => false : weak);
    if (!mended) for (const b of s.buildings) if (b.kind === 'wall' && weak(b.x, b.y)) b.hp = b.pathHp = Math.round(maxHp(b) * 0.3);
    for (const [x, y] of [[min + 2, max - 2], [max - 2, min + 2]] as const) add('tower', x, y);
    if (mended) step(s, s.buildings.filter((b, i) => b.kind === 'wall' && i % 7 === 0).map((b): Command => ({ t: 'brazier', x: b.x, y: b.y, on: true })));
  } else if (town === 'gate') {
    stone(() => false);
    if (mended) {
      step(s, [...ENGINES.map(([x, y]): Command => ({ t: 'build', kind: 'enginetower', x, y })), { t: 'build', kind: 'stairtower', x: MID - 3, y: min }, { t: 'build', kind: 'stairtower', x: MID + 3, y: max - 1 }]);
      finishAll(s);
    }
    for (const [x, y] of [[min + 2, max - 2], [max - 2, min + 2]] as const) add('tower', x, y);
    light();
  } else {
    stone(() => false);
    for (const [x, y] of [[min + 2, max - 2], [max - 2, min + 2], [min + 2, MID], [max - 2, MID]] as const) add('tower', x, y);
    for (const [x, y] of [[min - 12, MID], [max + 9, MID], [MID, min - 12], [MID - 5, max + 9]] as const) {
      add('farm', x, y);
      add('house', x + 4, y);
      add('house', x + 4, y + 3);
    }
    // 9l: the same 40 pikemen either way, by the farms or told to stand at the keep: extra men would spare it from everybody.
    for (const [k, [x, y]] of ([[min - 12, MID], [max + 9, MID], [MID, min - 12], [MID - 5, max + 9]] as const).entries())
      step(s, [{ t: 'squad', type: 'pike', size: 10, ...(mended ? { x: (x + 2) * TILE, z: (y + 5) * TILE } : { x: (MID + (k % 2 ? 6 : -6)) * TILE, z: (MID + (k > 1 ? 6 : -6)) * TILE }), fx: 0, fz: 1 }]);
    if (!mended) step(s, s.squads.map((q): Command => ({ t: 'order', squad: q.id, order: 'hold' })));
    light();
  }
  for (let i = 0; i < 12; i++) addVillager(s);
  // 9l: a tower needs people, so each has its archers: these towns are sound but for their one fault.
  for (const b of s.buildings.filter((o) => o.kind === 'tower').slice(0, GARRISON[town])) {
    const [x, z] = [(b.x + 0.5) * TILE, (b.y + 0.5) * TILE];
    step(s, [{ t: 'squad', type: 'archer', size: 6, x: x + (b.x < MID ? 5 : -5), z: z + (b.y < MID ? 5 : -5), fx: 0, fz: 1 }]);
    step(s, [{ t: 'order', squad: s.squads.at(-1)!.id, order: 'walls', x, z }]);
  }
  if (town === 'gate' && mended) {
    step(s, ENGINES.map(([x, y], i): Command => ({ t: 'engine', kind: i < 4 ? 'ballista' : 'catapult', x, y })));
    if (s.buildings.filter((b) => b.engine).length !== ENGINES.length) throw new Error(`gate town ${seed}: ${s.events.at(-1)?.msg}`);
  }
  return s;
}

/** As headless-raid's stone town: four ballistas along the sides, two catapults at corners, a stair tower north and south. */
const ENGINES = [[MID + 3, min], [MID - 3, max - 1], [min, MID + 2], [max - 1, MID - 3], [min, min], [max - 1, max - 1]] as const;

/** Houses inside the ring with two tiles or more to everything else. */
function spread(s: SimState, n: number): void {
  const clear = (x: number, y: number): boolean => {
    for (let j = -2; j < 4; j++) for (let i = -2; i < 4; i++) if (s.grid[(y + j) * GRID + x + i]) return false;
    return true;
  };
  for (let y = min + 3; y < max - 3 && n > 0; y++) for (let x = min + 3; x < max - 3 && n > 0; x++) if (clear(x, y)) addBuilding(s, 'house', x, y, true), n--;
}

export const points = (s: SimState): Map<number, number> =>
  new Map(s.buildings.map((b) => [b.id, (b.kind === 'keep' ? 10 : b.kind === 'wall' ? 0.1 : 1) * (b.hp / maxHp(b))]));

const near = (q: { ax: number; az: number }, foes: { x: number; z: number }[]): { x: number; z: number } => {
  const f = [...foes].sort((a, b) => Math.hypot(a.x - q.ax, a.z - q.az) - Math.hypot(b.x - q.ax, b.z - q.az))[0]!;
  return { x: f.x, z: f.z };
};

function harm(town: Town, lord: LordId, seed: number, size: number, mended: boolean): number {
  const s = build(town, seed, mended);
  for (let i = 0; i < 20 * TICK_HZ; i++) step(s);
  if (lord === 'widow') while (!isNight(s.tick)) step(s);
  const before = points(s);
  const folk = s.units.filter((u) => u.kind === 'villager').length;
  step(s, [{ t: 'raid', size, lord, edge: seed % 4 }]);
  const raid = s.raids.at(-1)!;
  const t0 = s.tick;
  while (!raid.done && s.outcome === 'playing' && s.tick - t0 < 200 * TICK_HZ) {
    step(s);
    // The pikemen's part a player would play: at the riders when they're near.
    if (s.squads.length && s.tick % 30 === 0) {
      const foes = s.units.filter((u) => u.raid === raid.id && u.hp > 0);
      const go = s.squads.filter((q) => q.type === 'pike' && mended && q.order === 'hold' && foes.some((u) => Math.hypot(u.x - q.ax, u.z - q.az) < 45));
      if (go.length) step(s, go.map((q): Command => ({ t: 'order', squad: q.id, order: 'attack', ...near(q, foes) })));
    }
  }
  const after = points(s);
  let sum = Math.max(0, folk - s.units.filter((u) => u.kind === 'villager').length);
  for (const [id, p] of before) sum += Math.max(0, p - (after.get(id) ?? 0));
  return sum;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const nums = args.filter((a) => !a.startsWith('--')).map(Number);
  const [seeds, size] = [nums[0] ?? 4, nums[1] ?? 26];
  const one = args.find((a) => a.startsWith('--one='))?.slice(6).split(',');
  if (one) {
    // A child: every lord against one town, as JSON.
    const [town, mended] = [one[0] as Town, one[1] === 'mended'];
    console.log(JSON.stringify(LORD_IDS.map((lord) => Array.from({ length: seeds }, (_, i) => harm(town, lord, i + 1, size, mended)))));
  } else {
    const only = args.find((a) => a.startsWith('--town='))?.slice(7).split(',') ?? TOWNS;
    const child = (town: Town, how: string): Promise<number[][]> => new Promise((done, fail) => {
      execFile(process.execPath, [fileURLToPath(import.meta.url), String(seeds), String(size), `--one=${town},${how}`], (e, out) => (e ? fail(e) : done(JSON.parse(out) as number[][])));
    });
    const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
    let bad = 0;
    await Promise.all(TOWNS.filter((t) => only.includes(t)).map(async (town) => {
      const [was, now] = await Promise.all([child(town, 'bad'), child(town, 'mended')]);
      const row = LORD_IDS.map((lord, i) => ({ lord, was: mean(was[i]!), now: mean(now[i]!), spared: mean(was[i]!) - mean(now[i]!) }));
      const most = [...row].sort((a, b) => b.spared - a.spared)[0]!;
      const ok = most.lord === PREY_OF[town];
      if (!ok) bad++;
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${town.padEnd(7)} ${row.map((r) => `${r.lord} ${r.was.toFixed(1)} -> ${r.now.toFixed(1)}`).join('   ')}   (mending should spare it most from ${PREY_OF[town]})`);
      if (args.includes('--verbose')) LORD_IDS.forEach((lord, i) => console.log(`      ${lord}: ${was[i]!.map((h) => h.toFixed(1)).join(' ')} -> ${now[i]!.map((h) => h.toFixed(1)).join(' ')}`));
    }));
    process.exitCode = bad ? 1 : 0;
  }
}
