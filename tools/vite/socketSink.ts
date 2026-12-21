// 7b B2: the socket viewer's save address, dev server only (apply: 'serve'; nothing here is in
// the build). POST /__sockets with the whole socket file as JSON: checked (same origin, JSON, at
// most MAX_BYTES, known names, finite numbers, offsets in range, unit quaternions), written to a
// temporary file and renamed over src/data/sockets.json (the path is fixed here, never from the
// request), then every crowd character whose entries changed is baked (`--only=<name>`), one
// bake at a time. Saving that file, or a bake writing public/units, doesn't reload the page.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import type { Plugin } from 'vite';
import { checkSockets, MAX_BYTES, type SocketFile } from '../../src/data/socketCheck.ts';
import { ANIMALS } from '../../src/dev/catalog.ts';
import { GEAR_KINDS } from '../bake/gear.ts';

export const SINK_URL = '/__sockets';
const ROOT = path.resolve(import.meta.dirname, '../..');
export const SOCKETS_FILE = path.join(ROOT, 'src/data/sockets.json');
const UNITS = path.join(ROOT, 'public/units');
/**
 * Known names: the crowd's characters are the baked files (one `<name>.bin` per CAST entry, the villagers' left out; not
 * read from tools/bake/cast.ts, whose imports reach sockets.json and would make Vite restart on
 * every save), the items the gear kinds.
 */
export const NAMES = { crowd: fs.readdirSync(UNITS).filter((f) => f.endsWith('.bin') && !f.startsWith('frames-') && !f.startsWith('villager') && !f.startsWith('_')).map((f) => f.slice(0, -4)).filter((n) => !(ANIMALS as readonly string[]).includes(n)), items: GEAR_KINDS };

/** Why a request is refused before its body is read, or null. */
export function requestProblem(r: { method?: string; origin?: string; host?: string; type?: string; length?: number }): { status: number; why: string } | null {
  if (r.method !== 'POST') return { status: 405, why: 'POST only' };
  if (!r.host || !r.origin || (r.origin !== `http://${r.host}` && r.origin !== `https://${r.host}`)) return { status: 403, why: 'same origin only' };
  if (!r.type?.startsWith('application/json')) return { status: 415, why: 'Content-Type must be application/json' };
  if (r.length !== undefined && r.length > MAX_BYTES) return { status: 413, why: `over ${MAX_BYTES} bytes` };
  return null;
}

/** Writes `text` to `file` through a temporary file and a rename (retried: Windows can hold the file). */
async function writeAtomic(file: string, text: string): Promise<void> {
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.promises.writeFile(tmp, text);
  for (let i = 0; ; i++) {
    try {
      await fs.promises.rename(tmp, file);
      return;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (i >= 8 || (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES')) {
        await fs.promises.rm(tmp, { force: true });
        throw e;
      }
      await new Promise((r) => setTimeout(r, 50 * (i + 1)));
    }
  }
}

/**
 * Checks and saves a socket file body. On success returns the characters whose crowd entries
 * changed (they need a bake); otherwise the reasons, and the file is left as it was.
 */
export async function saveSockets(body: string, file = SOCKETS_FILE): Promise<{ ok: true; changed: string[] } | { ok: false; errors: string[] }> {
  if (Buffer.byteLength(body) > MAX_BYTES) return { ok: false, errors: [`over ${MAX_BYTES} bytes`] };
  let x: unknown;
  try {
    x = JSON.parse(body);
  } catch (e) {
    return { ok: false, errors: [`not JSON: ${(e as Error).message}`] };
  }
  const errors = checkSockets(x, NAMES);
  if (errors.length) return { ok: false, errors };
  const next = x as SocketFile;
  let old: SocketFile = { version: 1, fp: {}, crowd: {} };
  try {
    old = JSON.parse(await fs.promises.readFile(file, 'utf8')) as SocketFile;
  } catch {
    // a missing or broken file: everything in the new one counts as changed
  }
  const names = new Set([...Object.keys(old.crowd ?? {}), ...Object.keys(next.crowd)]);
  const changed = [...names].filter((n) => JSON.stringify(old.crowd?.[n] ?? {}) !== JSON.stringify(next.crowd[n] ?? {}));
  await writeAtomic(file, `${JSON.stringify(next, null, 2)}\n`);
  return { ok: true, changed };
}

/** One bake at a time: each waits for the last. */
let queue: Promise<unknown> = Promise.resolve();
const node = (args: string[]): Promise<{ ok: boolean; out: string }> =>
  new Promise((resolve) => {
    execFile(process.execPath, args, { cwd: ROOT, timeout: 120_000 }, (err, stdout, stderr) => {
      resolve({ ok: !err, out: `${stdout}${err ? `\n${stderr || err.message}` : ''}`.trim().slice(-2000) });
    });
  });
/** Bakes one character, then runs the hold checks on it (cast-check: grips, clearance, gear through gear). */
export function bake(name: string): Promise<{ name: string; ok: boolean; out: string; checks: string }> {
  if (!NAMES.crowd.includes(name)) return Promise.resolve({ name, ok: false, out: 'unknown character', checks: '' });
  const run = async (): Promise<{ name: string; ok: boolean; out: string; checks: string }> => {
    const b = await node(['tools/bake-characters.ts', `--only=${name}`]);
    const c = b.ok ? await node(['tools/cast-check.ts', `--only=${name}`]) : { ok: false, out: '' };
    return { name, ok: b.ok, out: b.out, checks: c.out };
  };
  const p = queue.then(run, run);
  queue = p;
  return p;
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const len = req.headers['content-length'];
  const bad = requestProblem({ method: req.method, origin: req.headers.origin, host: req.headers.host, type: req.headers['content-type'], length: len === undefined ? undefined : Number(len) });
  if (bad) return send(res, bad.status, { ok: false, errors: [bad.why] });
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_BYTES) return send(res, 413, { ok: false, errors: [`over ${MAX_BYTES} bytes`] });
    chunks.push(c as Buffer);
  }
  const r = await saveSockets(Buffer.concat(chunks).toString('utf8'));
  if (!r.ok) return send(res, 400, r);
  const baked = [];
  for (const n of r.changed) baked.push(await bake(n));
  send(res, 200, { ok: true, changed: r.changed, baked });
}

export function socketSink(): Plugin {
  return {
    name: 'lanternfall-socket-sink',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(SINK_URL, (req, res) => {
        handle(req, res).catch((e: Error) => send(res, 500, { ok: false, errors: [e.message] }));
      });
    },
    handleHotUpdate(ctx) {
      // The page has the live copy already; a reload would drop its undo and camera.
      const f = path.resolve(ctx.file);
      if (f === SOCKETS_FILE || f.startsWith(UNITS + path.sep)) return [];
      return undefined;
    },
  };
}
