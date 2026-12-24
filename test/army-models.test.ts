// The raiders, soldiers and general: their files, their steady looks, what they're seen doing, and a quick look for
// things passing through each other (the whole check: node tools/army-motion.ts check).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { test } from 'node:test';
import { ACLIP, ARMED, ARMY_CLIPS, OUTFITS, TORCH_TIPS, withTorch, type ArmyClip } from '../src/data/armyClips.ts';
import { armyGait, easyStand, swingLoop, type Mood } from '../src/render/armyActs.ts';
import { ATTACK, type Body, createMotion } from '../src/render/motion.ts';
import { TICK_HZ } from '../src/sim/config.ts';
import { RAIDER_BODIES } from '../src/sim/lights.ts';
import { ARMY_FILES, readArmy, torchTip } from '../tools/people/army/files.ts';
import { readUnit } from '../tools/unitFile.ts';

// The game's drawing code reads the page's address (src/render/crowd.ts); nothing here draws.
declare global { var location: { href: string } }

const UNITS = new URL('../public/units/', import.meta.url);
const again = 'bake again (node tools/bake-army.ts)';
const PLAIN = ARMY_CLIPS.filter((c) => !c.endsWith('-torch'));

test('every armed body is baked, near and far, with the clips the game counts on', () => {
  const names = Object.values(ARMY_FILES).flat();
  assert.deepEqual(names.filter((n) => !n.startsWith('general')).sort(), ARMED.flatMap((a) => OUTFITS.map((o) => a + o)).sort());
  for (const n of names) for (const far of n.startsWith('general') ? [''] : ['', '-far']) {
    const b = readArmy(n + far), torch = /^raider(-scout)?(-[bc])?$/.test(n);
    assert.deepEqual(b.clips.map((c) => c.name), torch ? [...ARMY_CLIPS] : PLAIN, `${n}${far}: ${again}`);
    assert.ok(fs.existsSync(new URL(b.framesFile, UNITS)), `${n}${far}: its frames file`);
    assert.ok(b.triangles <= (far ? 960 : n.startsWith('general') ? 6600 : 4200), `${n}${far}: ${b.triangles} triangles`);
    // (8a: a clip this kind hasn't got points at its idle, so the last in the list needn't be the last in the file.)
    assert.equal(b.frames.length, Math.max(...b.clips.map((c) => c.start + c.count)) * b.bones * 12, `${n}${far}: frames`);
    // 9: the captive only stands there, tied: his own clip is `rest`.
    if (n === 'general-held') { assert.notEqual(b.clips.find((c) => c.name === 'rest')!.start, b.clips[0]!.start, 'his hands are tied'); continue; }
    const pace = (c: ArmyClip): number | undefined => b.clips.find((q) => q.name === c)!.speed;
    assert.equal(pace('walk'), 0.97);
    assert.equal(pace('run'), n.startsWith('general') ? 3.55 : 2.2, `${n}${far} runs at the pace the sim moves him`);
    assert.equal(pace('charge'), 2.2);
    if (n.startsWith('general')) assert.ok(!b.slot.some((s) => s >= 1 && s <= 4), `${n}: one fixed look, no dyes`);
    else assert.ok(b.slot.includes(4) && [1, 2, 5].some((s) => b.slot.includes(s)), `${n}${far}: skin, and cloth or the crest's cloth, take colours`);
  }
});

test('no unused motion files are left in public/units', () => {
  const files = fs.readdirSync(UNITS), used = new Set<string>();
  for (const f of files) if (!f.startsWith('frames-')) {
    const b = readUnit(new URL(f, UNITS)), n = b.readUInt32LE(0);
    for (const m of b.subarray(4, 4 + n).toString().matchAll(/frames-[0-9a-f]+\.bin/g)) used.add(m[0]);
  }
  assert.deepEqual(files.filter((f) => f.startsWith('frames-') && !used.has(f)), []);
});

test("the raiders the sim picks all have a body, and the torch's light is where the torch is", () => {
  for (const [b] of RAIDER_BODIES) assert.ok((ARMED as readonly string[]).includes(b), b);
  for (const body of ['raider', 'raider-scout']) {
    const b = readArmy(body);
    for (const c of ARMY_CLIPS) if (c.endsWith('-torch')) {
      const want = TORCH_TIPS[ACLIP[c]]!, got = torchTip(b, c);
      assert.ok(Math.hypot(...got.map((v, i) => v - want[i]!)) < 0.08, `${body} ${c}: flame at ${got.map((v) => v.toFixed(2))}, TORCH_TIPS says ${want}`);
    }
  }
  for (const c of ARMY_CLIPS) assert.ok(ARMY_CLIPS[withTorch(ACLIP[c])]!.endsWith('-torch') || c.endsWith('-torch'));
});

test('what a man is doing shows: at ease, on guard, charging, fleeing, cheering', () => {
  const pace = (c: number): number => (c === ACLIP.walk || c === ACLIP.advance ? 0.97 : 2.2);
  const go = (v: number, now: ArmyClip, mood: Mood, general = false) => armyGait(v, ACLIP[now], mood, general ? (c) => (c === ACLIP.run ? 3.55 : pace(c)) : pace, 1, ACLIP.rest, general);
  const clip = (...a: Parameters<typeof go>): string => ARMY_CLIPS[go(...a).clip]!;
  assert.deepEqual((['easy', 'ready', 'attack', 'flee', 'cheer'] as Mood[]).map((m) => clip(0, 'idle', m)), ['rest', 'guard', 'guard', 'crouch', 'cheer']);
  assert.equal(clip(1.2, 'idle', 'easy'), 'walk');
  assert.equal(clip(2.1, 'walk', 'easy'), 'run');
  assert.equal(clip(1.7, 'walk', 'attack'), 'charge');
  assert.equal(clip(1.2, 'walk', 'ready'), 'advance');
  assert.equal(clip(1.7, 'walk', 'flee'), 'flee');
  // The general walks where his men would run, and runs when he sprints.
  assert.equal(clip(2.1, 'walk', 'easy', true), 'walk');
  assert.equal(clip(5.2, 'walk', 'easy', true), 'run');
  // A little slack: a speed on the line doesn't flicker between walking and running.
  assert.equal(clip(1.8, 'run', 'easy'), 'run');
  assert.equal(clip(1.8, 'walk', 'easy'), 'walk');
  // Feet match the ground.
  const run = go(2.1, 'walk', 'easy');
  assert.ok(Math.abs(run.rate * 2.2 - 2.1) < 1e-9);
});

test('men with nothing to do stand in different ways, and each keeps to his for a while', () => {
  const men = Array.from({ length: 200 }, (_, i) => easyStand(i, 100, false));
  assert.deepEqual([...new Set(men)].sort((a, b) => a - b), [ACLIP.idle, ACLIP.rest].sort((a, b) => a - b));
  assert.equal(new Set(Array.from({ length: 200 }, (_, i) => easyStand(i, 100, true))).size, 3);
  const over = Array.from({ length: 240 }, (_, t) => easyStand(7, t, true));
  assert.ok(over.filter((c, i) => i && c !== over[i - 1]).length <= 11);
});

test("a blow lands when the sim's does, one after another", () => {
  const motion = createMotion();
  const b = { clip: -1, start: 0, rate: 1, loop: true, cd: 0 } as Body;
  const every = 36, period = every / TICK_HZ;
  const off: number[] = [];
  for (let tick = 0, cd = 10; tick < 300; tick++) {
    const t = tick / TICK_HZ;
    swingLoop(motion, b, cd, period, t);
    const phase = (((t - b.start) * b.rate) % ATTACK.seconds + ATTACK.seconds) % ATTACK.seconds;
    if (cd === every && tick > 12) off.push(Math.abs(phase - ATTACK.impact));
    cd = cd > 1 ? cd - 1 : every;
  }
  assert.ok(off.length >= 6 && Math.max(...off) < 0.05, `blade at the blow, seconds off: ${off.map((v) => v.toFixed(2))}`);
});

test('nothing passes through anything: raiders and swordsmen on guard, striking and running', () => {
  const out = execFileSync('node', ['tools/army-motion.ts', 'check', '--kinds=raiders,swords', '--clips=guard,chop,run', '--each=3'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  assert.match(out, /PASS\s*$/, out);
});
