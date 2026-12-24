// 7g: the lance riders' files (src/data/riders.ts, tools/bake-riders.ts): they fit the horse's clips frame for frame, he
// sits on it, and he comes off when it falls. What passes through what is tools/tack-check.ts.
import assert from 'node:assert/strict';
import test from 'node:test';
import { HORSE_SLOTS, horseClip, RIDERS, RIDER_CLIPS, riderClip } from '../src/data/riders.ts';
import { rideGait, SLOT } from '../src/render/riderActs.ts';
import { matsAt } from '../tools/bake/animals.ts';
import { skinPositions } from '../tools/bake/crowdFile.ts';
import { readCrowd } from '../tools/weapon-preview.ts';
import { readUnit } from '../tools/unitFile.ts';

const read = (n: string) => readCrowd(`public/units/${n}.bin`);
const head = (n: string): any => { const b = readUnit(`public/units/${n}.bin`); return JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()); };
const at = (c: any, frame: number): number[] => skinPositions(c.pos, c.bones, c.weights, matsAt({ ...c, positions: c.pos } as never, frame));
/** Lowest, middle and highest of a body's corners, or of some of them. */
const box = (p: number[], use: (i: number) => boolean = () => true): { lo: number[]; hi: number[] } => { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < p.length / 3; i++) if (use(i)) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k]!, p[i * 3 + k]!)), (hi[k] = Math.max(hi[k]!, p[i * 3 + k]!)); return { lo, hi }; };

test('riders: every clip has the frames and the pace of the horse’s, the fall longer', () => {
  const horse = head('horse');
  assert.deepEqual(horse.clips.map((c: any) => c.name.split(' ')[0]), [...HORSE_SLOTS]);
  for (const n of RIDERS) {
    const h = head(n);
    assert.equal(h.fps, horse.fps, n);
    assert.deepEqual(h.clips.map((c: any) => c.name.split(' ')[0]), [...RIDER_CLIPS], n);
    h.clips.forEach((c: any, i: number) => {
      const b = horse.clips[horseClip(i)], slot = HORSE_SLOTS[horseClip(i)];
      if (slot === 'graze') return;
      if (slot === 'fall') assert.ok(c.count > b.count, `${n}: he lies still after the horse does`);
      else assert.equal(c.count, b.count, `${n} ${c.name}`);
      assert.equal(c.speed ?? 0, b.speed ?? 0, `${n} ${c.name}`);
    });
  }
  assert.equal(RIDER_CLIPS[riderClip(6, true)], 'trot-low');
});

test('riders: up in the saddle at a walk, clear of the horse and on the ground after the fall', () => {
  const horse = read('horse');
  for (const n of ['lancer', 'lancer-war']) {
    const c = read(n), man = (i: number): boolean => c.slots![i] === 5; // his surcoat and shield, not the horse's cloth: told apart by height below
    for (const low of [false, true]) {
      const walk = c.clips[riderClip(1, low)]!, fall = c.clips[riderClip(4, low)]!;
      for (let f = 0; f < walk.count; f += 9) {
        const b = box(at(c, walk.start + f)), back = box(at(horse, horse.clips[1]!.start + f));
        assert.ok(b.hi[1]! > back.hi[1]! + 0.1, `${n}: his head is over the horse's`);
        assert.ok(b.lo[1]! > 0.5, `${n}: nothing drags at a walk (${b.lo[1]!.toFixed(2)})`);
      }
      const last = at(c, fall.start + fall.count - 1), end = box(last), rest = box(last, man);
      assert.ok(end.hi[1]! < 1.0, `${n}: nothing is left standing (${end.hi[1]!.toFixed(2)})`);
      assert.ok(end.lo[1]! > -0.06, `${n}: nothing sinks into the ground (${(end.lo[1]! * 1000).toFixed(0)} mm)`);
      assert.ok(rest.hi[0]! - rest.lo[0]! > 1, `${n}: he lies clear of the horse`);
      // Nothing jumps from one frame to the next: the fastest things are his flung hand (0.37 m) and a rein let go (0.25 m).
      let was = at(c, fall.start);
      for (let f = 1; f < fall.count; f++) {
        const p = at(c, fall.start + f);
        let far = 0;
        for (let i = 0; i < p.length; i += 3) far = Math.max(far, Math.hypot(p[i]! - was[i]!, p[i + 1]! - was[i + 1]!, p[i + 2]! - was[i + 2]!));
        assert.ok(far < 0.4, `${n}: a jump of ${far.toFixed(2)} m at frame ${f}`);
        was = p;
      }
    }
  }
});

test('riders: the gait follows the speed, hooves near their own pace, without flicker at the edges', () => {
  const pace = (s: number): number => ({ [SLOT.walk]: 1.09, [SLOT.trot]: 2.19, [SLOT.gallop]: 4.18 })[s]!;
  assert.equal(rideGait(0, -1, pace).slot, SLOT.idle);
  assert.equal(rideGait(1, SLOT.idle, pace).slot, SLOT.walk);
  const trot = rideGait(3.4, SLOT.idle, pace), gallop = rideGait(5.5, SLOT.trot, pace);
  assert.equal(trot.slot, SLOT.trot);
  assert.ok(Math.abs(trot.rate - 3.4 / 2.19) < 1e-9);
  assert.equal(gallop.slot, SLOT.gallop);
  // Between the edges he keeps the gait he's in.
  assert.equal(rideGait(4.2, SLOT.trot, pace).slot, SLOT.trot);
  assert.equal(rideGait(4.2, SLOT.gallop, pace).slot, SLOT.gallop);
});
