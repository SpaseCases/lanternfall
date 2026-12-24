// M12: the sounds are sound: finite, at their set level, no click at the start, no seam in a loop, no whistles;
// every tune is in time; and listening to the game never changes it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOOP, make, SHOT, type LoopId, type ShotId } from '../src/audio/bank.ts';
import { loudness, peak } from '../src/audio/dsp.ts';
import { above, beds, BLOWS, Ears, inHisEyes, nearestWater, pieceFor, place, wildCall, type Cue } from '../src/audio/ears.ts';
import { drawPiece, midi, tune } from '../src/audio/music.ts';
import { VCLIP } from '../src/data/villagerClips.ts';
import { ACTS } from '../tools/people/acts.ts';
import { TICK_HZ, TILE } from '../src/sim/config.ts';
import { hashState } from '../src/sim/hash.ts';
import { step } from '../src/sim/sim.ts';
import { emit } from '../src/sim/state.ts';
import { testTown } from '../src/sim/town.ts';
import { valleyFor } from '../src/sim/valley.ts';
import { measure } from '../tools/sound-check.ts';

const HEAVY = 6; // a very low blow may stop this far (dB) short of its level, at the ceiling
test('every one-shot is finite, starts silent, is near its level and has no whistle in it', () => {
  for (const id of Object.keys(SHOT) as ShotId[]) for (let take = 0; take < Math.min(2, SHOT[id][1]); take++) {
    const { channels: [b], rate } = make({ kind: 'shot', id, take });
    assert.ok(b!.every(Number.isFinite), id);
    assert.ok(Math.abs(b![0]!) < 0.01, `${id} clicks at the start`);
    assert.ok(Math.abs(b![b!.length - 1]!) < 0.01, `${id} is cut off`);
    assert.ok(peak(b!) <= 0.9, `${id} peak ${peak(b!)}`);
    const is = loudness(b!, rate);
    assert.ok(is < SHOT[id][0] + 1 && is > SHOT[id][0] - HEAVY, `${id} is ${is} dBA, wanted ${SHOT[id][0]}`);
    const m = measure(b!, rate);
    assert.ok(m.shrill < -9, `${id} whistles (${m.shrill})`);
    assert.ok(m.above3k < 0.2, `${id} is shrill: ${m.above3k} above 3 kHz`);
  }
});

test('takes of a sound differ, and a take is the same every time', () => {
  const a = make({ kind: 'shot', id: 'clash', take: 0 }), b = make({ kind: 'shot', id: 'clash', take: 1 });
  assert.notDeepEqual(a.channels[0]!.slice(0, 500), b.channels[0]!.slice(0, 500));
  assert.deepEqual(a.channels[0], make({ kind: 'shot', id: 'clash', take: 0 }).channels[0]);
});

test('loops run into themselves without a jump', () => {
  for (const id of ['wind', 'river', 'murmur', 'hooves'] as LoopId[]) {
    const { channels: [b], rate } = make({ kind: 'loop', id });
    assert.ok(b!.every(Number.isFinite), id);
    assert.ok(Math.abs(loudness(b!, rate, true) - LOOP[id]) < 2, id);
    let most = 0;
    for (let i = 1; i < b!.length; i++) most = Math.max(most, Math.abs(b![i]! - b![i - 1]!));
    assert.ok(Math.abs(b![0]! - b![b!.length - 1]!) <= most, `${id} jumps at its seam`);
  }
});

test('the tunes: notes read right, a short bar is refused, pieces play at a peak of 0.9 and differ by seed', () => {
  assert.equal(midi('a4'), 69);
  assert.equal(midi('bb3'), 58);
  assert.equal(midi('f#4'), 66);
  assert.throws(() => tune('a4:1 b4:1 | a4:3', 3));
  const [a] = drawPiece('winter', 12000, 1), [b] = drawPiece('winter', 12000, 2);
  assert.ok(a.every(Number.isFinite));
  assert.ok(peak(a) <= 0.901);
  assert.notDeepEqual(a.slice(60000, 61000), b.slice(60000, 61000));
});

test('the blows are where the villagers’ own movements have them', () => {
  for (const act of ['chop', 'hammer', 'pick', 'smith', 'beat'] as const) {
    const b = BLOWS[VCLIP[act]]!, a = ACTS[act];
    assert.equal(b.seconds, a.seconds, act);
    for (const at of b.at) assert.ok(a.keys.some((k) => k.t === at && 'ease' in k), `${act} lands at ${at}`);
  }
});

test('listening changes nothing in the game, and the first look is silent', () => {
  const s = testTown(1), quiet = testTown(1), ears = new Ears(), l = above(200, 200, 60, 1, 0);
  assert.deepEqual(ears.hear(s, l, { time: 0 }), []);
  for (let i = 0; i < 300; i++) {
    const c = i === 5 ? [{ t: 'raid' as const, size: 8 }] : [];
    step(s, c); step(quiet, c);
    ears.hear(s, l, { time: i / 30 });
    if (i % 30 === 0) beds(s, l, { sky: { cloud: 0, gloom: 0, rain: 0, snow: 0 }, season: 'spring', hour: 12, valley: valleyFor(s.seed) }, true);
  }
  assert.equal(hashState(s), hashState(quiet));
});

test('news, a building knocked down and a hammer’s blow are each heard once', () => {
  const s = testTown(1), ears = new Ears(), l = above(200, 200, 60, 1, 0);
  const ids = (c: Cue[]): string[] => c.map((x) => x.id);
  ears.hear(s, l, { time: 0 });
  emit(s, 'raidWarning', '');
  assert.ok(ids(ears.hear(s, l, { time: 0 })).includes('hornTown'));
  assert.ok(!ids(ears.hear(s, l, { time: 0 })).includes('hornTown'));
  const wall = s.buildings.findIndex((b) => b.kind === 'wall');
  s.buildings.splice(wall, 1);
  emit(s, 'destroyed', '');
  assert.ok(ids(ears.hear(s, l, { time: 0 })).includes('collapse'));
  const man = s.units.find((u) => u.kind === 'villager')!, near = above(man.x, man.z, 30, 1, 0);
  const at = (time: number): string[] => ids(ears.hear(s, near, { time, body: (id) => (id === man.id ? { shown: VCLIP.pick, start: 0, rate: 1 } : undefined) }));
  let n = 0;
  for (let t = 0; t < 1.8 * 5 * TICK_HZ; t++) n += at(t / TICK_HZ).filter((x) => x === 'pick').length;
  assert.equal(n, 5);
});

test('near is louder than far, right is right, and high up is fainter', () => {
  const l = above(100, 100, 40, 1, 0);
  assert.ok(place(l, 105, 100).gain > place(l, 180, 100).gain);
  assert.ok(place(l, 140, 100).pan > 0.3 && place(l, 60, 100).pan < -0.3);
  assert.ok(place(above(100, 100, 200, 1, 0), 105, 100).gain < place(l, 105, 100).gain);
  assert.equal(place(inHisEyes(5, 5, 1, 0), 5, 5).pan, 0);
});

test('music follows the season and the raid; the wild keeps its hours', () => {
  const s = testTown(1);
  s.raids.length = 0;
  assert.equal(pieceFor(s, 'autumn'), 'autumn');
  step(s, [{ t: 'raid', size: 5 }]);
  const r = s.raids.at(-1)!;
  r.seen = true;
  assert.equal(pieceFor(s, 'autumn'), 'danger');
  r.broke = true;
  assert.equal(pieceFor(s, 'autumn'), 'autumn');
  const sky = { cloud: 0, gloom: 0, rain: 0, snow: 0 }, valley = valleyFor(1);
  assert.equal(wildCall({ sky, season: 'spring', hour: 10, valley }, 0.1), 'cuckoo');
  assert.equal(wildCall({ sky, season: 'winter', hour: 23, valley }, 0.1), 'owl');
  assert.equal(wildCall({ sky: { ...sky, rain: 1 }, season: 'spring', hour: 10, valley }, 0.1), null);
});

test('the nearest water is water', () => {
  const v = valleyFor(1), w = nearestWater(v, 380, 380)!;
  const t = Math.floor(w.z / TILE) * v.w + Math.floor(w.x / TILE);
  assert.ok(v.riverOf[t]! > 0 || v.creeks.some((c) => c.includes(t)));
});
