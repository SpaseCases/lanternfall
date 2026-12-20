// 7b B1/B2: the socket file. Empty means today's code; an entry moves the shield in the view
// model and a crowd item in the bake by the same offset it says.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { checkSockets, setSockets, sockets, type SocketFile } from '../src/data/sockets.ts';
import { createViewModel, SHOULDER, shieldDefault } from '../src/render/general/viewModel.ts';
import { swungRound } from '../src/dev/holdChecks.ts';
import type { General } from '../src/sim/types.ts';
import { CAST } from '../tools/bake/cast.ts';
import { GEAR_KINDS } from '../tools/bake/gear.ts';
import { bakeQuaternius } from '../tools/bake/quaternius.ts';

const EMPTY: SocketFile = { version: 1, fp: {}, crowd: {} };
const NAMES = { crowd: CAST.map((c) => c.name), items: GEAR_KINDS };
const general = (over: Partial<General>): General => ({ weapon: 'sword', swing: -1, combo: 0, blocking: false, draw: 0, swingTick: -1, ...over }) as unknown as General;

function shieldAt(blocking: boolean): THREE.Vector3 {
  const vm = createViewModel();
  for (let i = 0; i < 60; i++) vm.update(general({ blocking }), 0, 0.05, 0, false);
  vm.group.updateMatrixWorld(true);
  return new THREE.Vector3().setFromMatrixPosition(vm.group.getObjectByName('shield')!.matrixWorld);
}

test('sockets: the committed file is empty and valid', () => {
  assert.deepEqual(sockets(), EMPTY);
  assert.deepEqual(checkSockets(sockets(), NAMES), []);
});

test('sockets: an fp entry puts the shield where it says, at rest and at block', () => {
  setSockets(EMPTY);
  const rest0 = shieldAt(false);
  const block0 = shieldAt(true);
  // The built place written back as an entry changes nothing.
  assert.ok(shieldAt(false).distanceTo(new THREE.Vector3(...shieldDefault('rest').p)) < 1e-6, 'shieldDefault matches the built rest');
  // Each moved by swinging it round the shoulder, so the strapped arm still reaches it.
  const rest = swungRound(shieldDefault('rest'), new THREE.Vector3(0, 1, 0), -0.12);
  const block = swungRound(shieldDefault('block'), new THREE.Vector3(1, 0, 0), 0.08);
  assert.ok(new THREE.Vector3(...rest.p).distanceTo(rest0) > 0.04);
  setSockets({ version: 1, fp: { shield: { rest, block } }, crowd: {} });
  try {
    assert.ok(shieldAt(false).distanceTo(new THREE.Vector3(...rest.p)) < 1e-6, `rest at the entry (${shieldAt(false).toArray()} vs ${rest.p})`);
    const b = shieldAt(true);
    assert.ok(b.distanceTo(new THREE.Vector3(...block.p)) < 1e-6, `block at the entry (${b.toArray().map((v) => v.toFixed(3))})`);
    assert.ok(b.distanceTo(block0) > 0.02);
  } finally {
    setSockets(EMPTY);
  }
});

test('sockets: a shield place the strapped arm cannot reach turns about the bar as little as it must, and says so', () => {
  const far = shieldDefault('rest');
  far.p[0] += 0.12;
  setSockets({ version: 1, fp: { shield: { rest: far } }, crowd: {} });
  try {
    const vm = createViewModel();
    for (let i = 0; i < 60; i++) vm.update(general({}), 0, 0.05, 0, false);
    vm.group.updateMatrixWorld(true);
    assert.ok(Math.abs(vm.shield.turn) > 0.01, `turned ${vm.shield.turn.toFixed(3)} rad`);
    // The elbow is UPPER from the shoulder (within the 1 cm band) whenever it reached.
    const e = new THREE.Vector3().setFromMatrixPosition(vm.group.getObjectByName('elbow-l')!.matrixWorld);
    if (vm.shield.reached) assert.ok(Math.abs(e.distanceTo(SHOULDER.l) - 0.44) <= 0.0101, `elbow ${e.distanceTo(SHOULDER.l).toFixed(3)} m from the shoulder`);
  } finally {
    setSockets(EMPTY);
  }
});

test('sockets: a crowd entry moves the item in the bake by its offset (metres)', () => {
  const knight = CAST.find((c) => c.name === 'knight')!;
  setSockets(EMPTY);
  const before = bakeQuaternius(knight).baked;
  setSockets({ version: 1, fp: {}, crowd: { knight: { sword: { bone: 'hand_r', p: [0.05, 0, 0], q: [0, 0, 0, 1] } } } });
  let after;
  let unit = 1;
  try {
    const r = bakeQuaternius(knight);
    after = r.baked;
    unit = new THREE.Vector3().setFromMatrixScale(r.fix).x; // positions stay in file units; fix scales them to metres
  } finally {
    setSockets(EMPTY);
  }
  assert.equal(after.positions.length, before.positions.length);
  const moved: number[] = [];
  let d0: THREE.Vector3 | null = null;
  for (let i = 0; i < before.positions.length; i += 3) {
    const d = new THREE.Vector3(after.positions[i]! - before.positions[i]!, after.positions[i + 1]! - before.positions[i + 1]!, after.positions[i + 2]! - before.positions[i + 2]!);
    if (d.length() < 1e-6) continue;
    moved.push(i / 3);
    d0 ??= d;
    assert.ok(d.distanceTo(d0) < 1e-4, 'every moved vertex moved the same way');
  }
  assert.ok(moved.length > 20, `${moved.length} vertices moved`);
  assert.ok(Math.abs(d0!.length() * unit - 0.05) < 1e-4, `moved ${(d0!.length() * unit * 100).toFixed(3)} cm (want 5)`);
});

test('sockets: each kind of bad file is refused with a reason', () => {
  const ok = { bone: 'hand_r', p: [0, 0, 0], q: [0, 0, 0, 1] };
  const bad: [unknown, RegExp][] = [
    [null, /not an object/],
    [{ ...EMPTY, version: 2 }, /version/],
    [{ ...EMPTY, extra: 1 }, /unknown key "extra"/],
    [{ ...EMPTY, fp: { sword: {} } }, /unknown item "sword"/],
    [{ ...EMPTY, fp: { shield: { swing: { p: [0, 0, 0], q: [0, 0, 0, 1] } } } }, /unknown pose "swing"/],
    [{ ...EMPTY, fp: { shield: { rest: { p: [0, 0, 1.3], q: [0, 0, 0, 1] } } } }, /over 1.2 m/],
    [{ ...EMPTY, crowd: { nobody: { sword: ok } } }, /unknown character "nobody"/],
    [{ ...EMPTY, crowd: { knight: { lute: ok } } }, /unknown item "lute"/],
    [{ ...EMPTY, crowd: { knight: { sword: { ...ok, p: [0.6, 0, 0] } } } }, /over 0.5 m/],
    [{ ...EMPTY, crowd: { knight: { sword: { ...ok, p: [Number.NaN, 0, 0] } } } }, /three finite numbers/],
    [{ ...EMPTY, crowd: { knight: { sword: { ...ok, p: [0, 0] } } } }, /three finite numbers/],
    [{ ...EMPTY, crowd: { knight: { sword: { ...ok, q: [0, 0, 0, 2] } } } }, /not 1/],
    [{ ...EMPTY, crowd: { knight: { sword: { ...ok, bone: '../x' } } } }, /bone name/],
    [{ ...EMPTY, crowd: { knight: { sword: { ...ok, why: 1 } } } }, /unknown key "why"/],
  ];
  for (const [x, why] of bad) {
    const e = checkSockets(x, NAMES);
    assert.ok(e.some((m) => why.test(m)), `${JSON.stringify(x)}: ${e.join('; ') || 'accepted'}`);
  }
  assert.deepEqual(checkSockets({ ...EMPTY, crowd: { knight: { sword: ok } } }, NAMES), []);
});
