// 31: pictures of the siege camp by night, in headless Chromes of its own on a running preview build (npm run preview).
// node tools/sortie-shots.ts <out folder> [port 4180] [jobs: above,near,eyes,seen,burning] [--dpr=1] [--seed=1]
//   above, near: the camp asleep from overhead.  eyes: through his eyes, creeping in.  seen: a guard has him.
//   camps, asleep (32; need --town=<save>, from two-camps-check --save): both siege camps of a town from above, by day and by night, then each.
//   burning: a catapult alight, from his eyes and from above.  Prints a line per job: errors, the prompt, the eye.

import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { hourOf } from '../src/sim/clock.ts';
import { step } from '../src/sim/sim.ts';
import { siegeFort } from '../src/sim/town.ts';
import type { SimState } from '../src/sim/types.ts';
import { besiege } from './siege-pieces.ts';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const flag = (k: string, d: string): string => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const out = resolve(args[0] ?? 'asset-shots/sortie');
const port = args[1] ?? '4180';
const jobs = (args[2] ?? 'above,near,eyes,seen,burning').split(',');
mkdirSync(out, { recursive: true });
const sleep = (s: number): Promise<void> => new Promise((r) => setTimeout(r, s * 1000));

// The town: a stone fort, a big army camped before it, and an hour of its sleep gone by.
// 32: or a town of its own, as it was saved.
const town = flag('town', '');
const s = town ? (JSON.parse(readFileSync(town, 'utf8')) as SimState) : siegeFort(Number(flag('seed', '1')));
if (!town) while (Math.abs(hourOf(s.tick) - 12) > 0.05) step(s);
const raid = town ? s.raids.filter((r) => r.siege && !r.done)[0]! : besiege(s, 0, ['catapult', 'catapult', 'ram', 'tower'], 3, 3, true);
if (!town || jobs.includes('asleep')) {
  while (!raid.camp?.asleep) step(s);
  for (let i = 0; i < 450; i++) step(s);
} else while (Math.abs(hourOf(s.tick) - 9) > 0.05 && s.outcome === 'playing') step(s); // the morning, everything built
const FILE = `sortie-${process.pid}.json`;
writeFileSync(join('dist', FILE), JSON.stringify(s));
const cat = s.units.find((u) => u.engine === 'catapult') ?? { x: raid.gx + 1, z: raid.gz };
const [gx, gz] = [raid.gx, raid.gz];

interface Page { js(code: string): Promise<any>; shot(name: string): Promise<void> }
const H = 'window.__lanternfall';
const pose = (tx: number, tz: number, dist: number, pitch: number, yaw = 0.6): string => `${H}.camPose(${JSON.stringify({ tx, tz, dist, pitch, yaw })})`;
/** The general in first person at (x, z), looking at (lx, lz). */
const stand = async (p: Page, x: number, z: number, lx: number, lz: number, pitch = -0.05): Promise<void> => {
  await p.js(`${H}.firstPerson(true)`);
  await sleep(0.5);
  await p.js(`(() => { const s = ${H}.state, u = s.units.find((o) => o.id === s.general.unit); u.x = ${x}; u.z = ${z}; ${H}.look(${Math.atan2(-(lx - x), -(lz - z))}, ${pitch}); })()`);
};
const says = `({ prompt: document.querySelector('.gen-prompt')?.textContent, eye: document.querySelector('.gen-eye')?.title, hour: ${H}.state.tick, asleep: ${H}.state.raids[0].camp?.asleep })`;
/** From the fire out through the catapult, `d` metres beyond it: he comes from the dark. */
const out_ = (d: number): [number, number] => { const l = Math.hypot(cat.x - gx, cat.z - gz); return [cat.x + ((cat.x - gx) / l) * d, cat.z + ((cat.z - gz) / l) * d]; };

/** 32: the town between its two camps, then each camp. */
const both = (name: string) => async (p: Page): Promise<unknown> => {
  const camps = s.raids.filter((r) => r.siege && !r.done);
  const k = s.buildings.find((b) => b.kind === 'keep')!;
  const mid = (f: (r: typeof raid) => number, own: number): number => (camps.reduce((a, r) => a + f(r), 0) + own) / (camps.length + 1);
  // The panels would lie over the camps; the time stands still, or a slow page plays on past the hour.
  await p.js(`document.getElementById('hud').style.display = 'none'; ${pose(mid((r) => r.gx, k.x * 2 + 3), mid((r) => r.gz, k.y * 2 + 3), 170, 1.1)}`);
  await sleep(3);
  await p.shot(`${name}-both`);
  const stats = await p.js(`${H}.stats()`);
  for (const [i, r] of camps.entries()) {
    await p.js(pose(r.gx, r.gz, 44, 0.85));
    await sleep(2);
    await p.shot(`${name}-${i + 1}`);
  }
  return stats;
};

const ACTS: Record<string, (p: Page) => Promise<unknown>> = {
  camps: both('day'),
  asleep: both('night'),
  async above(p) { await p.js(pose(gx, gz, 46, 0.85)); await sleep(3); await p.shot('above'); return p.js(`${H}.stats()`); },
  async near(p) { await p.js(pose(gx, gz, 19, 0.6)); await sleep(3); await p.shot('near'); },
  async eyes(p) {
    await stand(p, ...out_(9), gx, gz);
    await sleep(1.2);
    await p.shot('eyes-far');
    const far = await p.js(says);
    await stand(p, ...out_(2.2), cat.x, cat.z, -0.12);
    await sleep(0.6);
    await p.shot('eyes-engine');
    return [far, await p.js(says)];
  },
  async seen(p) {
    const g = s.units.find((u) => u.id === raid.camp!.watch[0])!;
    // (He walks on while the picture loads: stood in front of him where he is now.)
    await p.js(`${H}.firstPerson(true)`);
    await sleep(0.5);
    const [x, z, lx, lz] = await p.js(`(() => { const u = ${H}.state.units.find((o) => o.id === ${g.id}); return [u.x + (u.x - ${gx}) * 0.27, u.z + (u.z - ${gz}) * 0.27, u.x, u.z]; })()`);
    await stand(p, x, z, lx, lz);
    await sleep(0.4);
    await p.shot('seen');
    return p.js(says);
  },
  async burning(p) {
    await stand(p, ...out_(2.4), cat.x, cat.z, -0.1);
    await p.js(`${H}.fpInput({ held: true })`);
    await sleep(1.6);
    await p.shot('kindling');
    await sleep(2);
    await p.js(`${H}.fpInput(null)`);
    // He backs off as it catches (and can't be killed, for the picture).
    await p.js(`(() => { const s = ${H}.state; s.units.find((o) => o.id === s.general.unit).hp = 1e6; })()`);
    await stand(p, ...out_(15), cat.x, cat.z, 0);
    await sleep(2);
    await p.shot('burning-eyes');
    await p.js(`${H}.firstPerson(false); ${pose(cat.x, cat.z, 22, 0.65)}`);
    await sleep(0.8);
    await p.js(pose(cat.x, cat.z, 22, 0.65));
    await sleep(0.7);
    await p.shot('burning-above');
    return p.js(says);
  },
};

async function open(job: string, i: number): Promise<void> {
  const cdp = 9440 + i;
  const dir = mkdtempSync(join(tmpdir(), 'sortie-'));
  const chrome = spawn(CHROME, ['--headless=new', `--user-data-dir=${dir}`, `--remote-debugging-port=${cdp}`, '--no-first-run', '--mute-audio', '--window-size=1280,800', 'about:blank'], { stdio: 'ignore' });
  try {
    let tab: any;
    for (let k = 0; k < 60 && !tab; k++) { await sleep(0.25); tab = await fetch(`http://127.0.0.1:${cdp}/json`).then((r) => r.json()).then((l: any) => l.find((t: any) => t.type === 'page')).catch(() => null); }
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((r) => { ws.onopen = r; });
    let n = 0;
    const waits = new Map<number, (v: any) => void>();
    const errors: string[] = [];
    ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data));
      if (m.id) waits.get(m.id)?.(m.result ?? m.error);
      else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a: any) => a.value ?? a.description).join(' '));
    };
    const send = (method: string, params: object = {}): Promise<any> => new Promise((r) => { waits.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
    const js = async (expression: string): Promise<any> => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result?.value; };
    const shot = async (name: string): Promise<void> => writeFileSync(join(out, `${name}.jpg`), Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 86 })).data, 'base64'));
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: Number(flag('dpr', '1')), mobile: false });
    await send('Page.navigate', { url: `http://localhost:${port}/?seed=1&house=frontier` });
    for (let k = 0; k < 200 && !(await js(`!!${H}?.state`)); k++) await sleep(0.2);
    if (town) await js(`${H}.pause(true)`);
    await js(`${H}.openTown('/${FILE}')`);
    await sleep(4); // the cast's files
    const got = await ACTS[job]!({ js, shot });
    console.log(`${job}: ${JSON.stringify(got)}${errors.length ? `  ERRORS ${[...new Set(errors)].join(' | ').slice(0, 600)}` : ''}`);
    ws.close();
  } catch (e) {
    console.log(`${job}: FAILED ${e instanceof Error ? e.message : e}`);
    process.exitCode = 1;
  } finally {
    chrome.kill();
    await sleep(0.5);
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* Chrome lets go of it later */ }
  }
}

for (let i = 0; i < jobs.length; i += 3) await Promise.all(jobs.slice(i, i + 3).map((j, k) => open(j, i + k)));
rmSync(join('dist', FILE));
