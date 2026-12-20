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
