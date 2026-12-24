// 9p-b: the livestock as drawn: as many as the sim counts, inside their fence, down at night (nothing here changes the sim).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BEAST, createFlockLife, youngIn, type DrawnAnimal } from '../src/render/flockLife.ts';
import { goodsOf } from '../src/render/haulModels.ts';
import { FARM_BODIES } from '../src/data/farmAnimals.ts';
import { layPasture } from '../src/sim/build.ts';
import { hourOf } from '../src/sim/clock.ts';
import { BUILDINGS, DAY_TICKS, DAYS_PER_SEASON, GRID, TILE } from '../src/sim/config.ts';
import { hashState } from '../src/sim/hash.ts';
import { clearTrees } from '../src/sim/nodes.ts';
import { addBuilding, createState } from '../src/sim/state.ts';
import type { SimState } from '../src/sim/types.ts';
import { readUnit } from '../tools/unitFile.ts';

const MID = GRID / 2;
/** The next tick at which it is `hour`. */
const at = (s: SimState, hour: number): void => { do s.tick++; while (Math.abs(hourOf(s.tick) - hour) > 0.05); };

function farm(): SimState {
  const s = createState(5, { territory: false });
  Object.assign(s, { nextRaid: 1e9, wood: 500, stone: 100 });
  clearTrees(s, MID - 12, MID - 6, 32, 20);
  addBuilding(s, 'byre', MID + 5, MID - 4, true);
  assert.ok(layPasture(s, MID + 5, MID, MID + 12, MID + 5, 'cow') && layPasture(s, MID + 9, MID - 4, MID + 14, MID - 2, 'sheep'), s.events.at(-1)?.msg);
  const coop = addBuilding(s, 'coop', MID - 8, MID, true), pen = addBuilding(s, 'pigpen', MID - 8, MID + 4, true);
  coop.turn = 1;
  s.pastures[0]!.flock.n = 8;
  s.pastures[1]!.flock.n = 6;
  coop.flock!.n = 12;
  pen.flock!.n = 8;
  at(s, 10);
  return s;
}
const run = (s: SimState, life = createFlockLife(), seconds = 1, t0 = 0, look: (l: readonly DrawnAnimal[]) => void = () => {}): readonly DrawnAnimal[] => {
  let l: readonly DrawnAnimal[] = [];
  for (let t = 0; t < seconds; t += 1 / 20) look((l = life.place(s, 1 / 20, t0 + t, [], () => 0.6)));
  return l;
};

test('every animal the sim counts is drawn, the newest few smaller, in its own fence and clear of the others', () => {
  const s = farm(), hash = hashState(s);
  for (const season of [0, 3]) {
    s.tick += season * DAYS_PER_SEASON * DAY_TICKS;
    const was = new Map<number, [number, number]>();
    let far = 0, walked = 0, worst = 0;
    run(s, createFlockLife(), 150, 0, (l) => {
      assert.equal(l.length, 34);
      for (const a of l) {
        const p = was.get(a.serial);
        if (p) (far = Math.max(far, Math.hypot(a.x - p[0], a.z - p[1]))), (walked += Math.hypot(a.x - p[0], a.z - p[1]));
        was.set(a.serial, [a.x, a.z]);
        const f = a.b ? { x: a.b.x, y: a.b.y, w: BUILDINGS[a.b.kind].size, h: BUILDINGS[a.b.kind].size } : s.pastures.find((q) => q.flock.kind === a.kind)!;
        const in_ = a.b ? 0.3 : BEAST[a.kind].edge - 0.01;
        assert.ok(a.x >= f.x * TILE + in_ && a.x <= (f.x + f.w) * TILE - in_ && a.z >= f.y * TILE + in_ && a.z <= (f.y + f.h) * TILE - in_, `${a.kind} out at ${a.x}, ${a.z}`);
        for (const o of l) if (o !== a && o.kind === a.kind) worst = Math.max(worst, 1 - Math.hypot(a.x - o.x, a.z - o.z) / (BEAST[a.kind].r * (a.size + o.size)));
      }
    });
    assert.ok(far < 0.12, `one jumps ${far} m in a frame`);
    assert.ok(walked > 60, `they hardly move: ${walked} m`);
    assert.ok(worst < 0.5, `two stand in each other: ${worst}`);
  }
  const l = run(s);
  assert.equal(l.filter((a) => a.kind === 'cow' && a.size < 0.85).length, youngIn(8));
  assert.equal(l.filter((a) => /cock|bull|ram/.test(a.body)).length, 3, 'one cock, one bull, one ram');
  s.tick = farm().tick;
  assert.equal(hashState(s), hash);
});

test('at night the hens go in and the rest lie down; in the morning they are up again', () => {
  const s = farm(), life = createFlockLife();
  run(s, life, 5);
  at(s, 21.5);
  let l = run(s, life, 90, 5);
  assert.equal(l.filter((a) => a.kind === 'hen').length, 0, 'hens still out');
  assert.ok(l.length === 22 && l.every((a) => a.up < -0.1), 'some still stand');
  at(s, 8);
  l = run(s, life, 90, 100);
  assert.equal(l.length, 34);
  assert.ok(l.filter((a) => a.up === 0).length > 24, 'they stay down');
  // One is slaughtered, two are born.
  s.pastures[0]!.flock.n--;
  s.pastures[1]!.flock.n += 2;
  l = run(s, life, 1, 200);
  assert.deepEqual([l.filter((a) => a.kind === 'cow').length, l.filter((a) => a.kind === 'sheep').length], [7, 8]);
});

test('every farm animal has a light body on its own frames, and what keepers carry looks like itself', () => {
  for (const n of [...FARM_BODIES, 'cow', 'bull']) {
    const [full, light] = [n, `${n}-far`].map((f) => { const b = readUnit(new URL(`../public/units/${f}.bin`, import.meta.url)); return JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()); });
    assert.ok(light.triangles <= 1300 && light.triangles < full.triangles, `${n}: ${light.triangles}`);
    assert.deepEqual([light.frames, light.clips, light.boneCount], [full.frames, full.clips, full.boneCount], `${n}: thin again (node tools/bake-animals.ts --only=thin)`);
  }
  for (const r of ['eggs', 'milk', 'hay', 'wool'] as const) assert.equal(goodsOf(r), r);
});
