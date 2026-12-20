// 7b B2: the save address refuses each kind of bad request and leaves the file as it was; a
// good save writes the file and names the characters whose crowd entries changed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MAX_BYTES } from '../src/data/sockets.ts';
import { CAST } from '../tools/bake/cast.ts';
import { NAMES, requestProblem, saveSockets } from '../tools/vite/socketSink.ts';

const okReq = { method: 'POST', origin: 'http://localhost:5180', host: 'localhost:5180', type: 'application/json', length: 100 };

test('socket sink: its known characters are the CAST', () => {
  assert.deepEqual([...NAMES.crowd].sort(), CAST.map((c) => c.name).sort());
});

test('socket sink: refused requests (method, origin, type, size)', () => {
  assert.equal(requestProblem(okReq), null);
  assert.equal(requestProblem({ ...okReq, method: 'GET' })?.status, 405);
  assert.equal(requestProblem({ ...okReq, origin: 'http://evil.test' })?.status, 403);
  assert.equal(requestProblem({ ...okReq, origin: undefined })?.status, 403);
  assert.equal(requestProblem({ ...okReq, type: 'text/plain' })?.status, 415);
  assert.equal(requestProblem({ ...okReq, length: MAX_BYTES + 1 })?.status, 413);
});

test('socket sink: bad bodies are refused and the file is untouched; a good one is written', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sockets-'));
  const file = path.join(dir, 'sockets.json');
  const start = '{ "version": 1, "fp": {}, "crowd": {} }\n';
  fs.writeFileSync(file, start);
  try {
    for (const [body, why] of [
      ['{nope', /not JSON/],
      ['x'.repeat(MAX_BYTES + 1), /over/],
      [JSON.stringify({ version: 1, fp: {}, crowd: { knight: { sword: { bone: 'hand_r', p: [1, 0, 0], q: [0, 0, 0, 1] } } } }), /over 0.5 m/],
      [JSON.stringify({ version: 1, fp: { shield: { rest: { p: [0, 0, 0], q: [0, 0, 0, 0.5] } } }, crowd: {} }), /not 1/],
    ] as const) {
      const r = await saveSockets(body, file);
      assert.ok(!r.ok && r.errors.some((e) => why.test(e)), `${body.slice(0, 60)}: ${JSON.stringify(r)}`);
      assert.equal(fs.readFileSync(file, 'utf8'), start);
    }
    const good = { version: 1, fp: {}, crowd: { knight: { sword: { bone: 'hand_r', p: [0.01, 0, 0], q: [0, 0, 0, 1] } } } };
    const r = await saveSockets(JSON.stringify(good), file);
    assert.deepEqual(r, { ok: true, changed: ['knight'] });
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), good);
    assert.deepEqual(fs.readdirSync(dir), ['sockets.json'], 'no temporary file left');
    // The same file again changes no one.
    assert.deepEqual(await saveSockets(JSON.stringify(good), file), { ok: true, changed: [] });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('socket sink: a saved change reads back the same in the view model and in the bake', async () => {
  const THREE = await import('three');
  const { setSockets } = await import('../src/data/sockets.ts');
  const { createViewModel, shieldDefault } = await import('../src/render/general/viewModel.ts');
  const { swungRound } = await import('../src/dev/holdChecks.ts');
  const { bakeQuaternius } = await import('../tools/bake/quaternius.ts');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sockets-'));
  const file = path.join(dir, 'sockets.json');
  // Swung round the shoulder (the strapped arm reaches it, so it lands exactly there).
  const rest = swungRound(shieldDefault('rest'), new THREE.Vector3(1, 0, 0), 0.1);
  const want = { version: 1, fp: { shield: { rest } }, crowd: { knight: { sword: { bone: 'hand_r', p: [0, 0.02, 0], q: [0, 0, 0, 1] } } } };
  const knight = CAST.find((c) => c.name === 'knight')!;
  try {
    assert.ok((await saveSockets(JSON.stringify(want), file)).ok);
    const before = bakeQuaternius(knight).baked.positions;
    setSockets(JSON.parse(fs.readFileSync(file, 'utf8')));
    const vm = createViewModel();
    for (let i = 0; i < 60; i++) vm.update({ weapon: 'sword', swing: -1, combo: 0, blocking: false, draw: 0, swingTick: -1 } as never, 0, 0.05, 0, false);
    vm.group.updateMatrixWorld(true);
    const at = new THREE.Vector3().setFromMatrixPosition(vm.group.getObjectByName('shield')!.matrixWorld);
    assert.ok(at.distanceTo(new THREE.Vector3(...rest.p)) < 1e-6, 'the view model puts the shield at the saved place');
    const r = bakeQuaternius(knight);
    const unit = new THREE.Vector3().setFromMatrixScale(r.fix).x;
    let most = 0;
    for (let i = 0; i < before.length; i += 3) most = Math.max(most, Math.hypot(r.baked.positions[i]! - before[i]!, r.baked.positions[i + 1]! - before[i + 1]!, r.baked.positions[i + 2]! - before[i + 2]!) * unit);
    assert.ok(Math.abs(most - 0.02) < 1e-4, `the bake moved the sword ${(most * 100).toFixed(3)} cm (saved 2)`);
  } finally {
    setSockets({ version: 1, fp: {}, crowd: {} });
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
