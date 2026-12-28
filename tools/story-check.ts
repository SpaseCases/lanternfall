// 35: opens the town's story from the end screen of a running build, in a headless Chrome of its own: every page by key and by
// button, the saved picture, closing it (about 20 s).   node tools/story-check.ts <out folder> [port 4180] [1280x800]

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out = resolve(process.argv[2] ?? 'story-check');
const [w, h] = (process.argv[4] ?? '1280x800').split('x').map(Number);
const port = 9360 + (w! % 100);
mkdirSync(out, { recursive: true });
const sleep = (s: number): Promise<void> => new Promise((r) => setTimeout(r, s * 1000));
const chrome = spawn(CHROME, ['--headless=new', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'story-'))}`, `--remote-debugging-port=${port}`, '--no-first-run', '--mute-audio', `--window-size=${w},${h}`, 'about:blank'], { stdio: 'ignore' });
let bad = 0;
const check = (ok: boolean, what: string): void => { console.log(`${ok ? 'ok ' : 'BAD'} ${what}`); if (!ok) bad++; };
try {
  let tab: any;
  for (let k = 0; k < 60 && !tab; k++) { await sleep(0.25); tab = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l: any) => l.find((t: any) => t.type === 'page')).catch(() => null); }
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
  const until = async (code: string, seconds = 25): Promise<boolean> => { for (let k = 0; k < seconds * 5; k++) { if (await js(code)) return true; await sleep(0.2); } return false; };
  const shot = async (name: string): Promise<void> => writeFileSync(join(out, `${name}.jpg`), Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 })).data, 'base64'));
  const key = async (k: string): Promise<void> => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: k, code: k }); };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: out });
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `http://localhost:${process.argv[3] ?? 4180}/?house=merchant&seed=5` });
  check(await until('!!window.__lanternfall?.state'), 'the town opens');
  await js(`(() => { const s = __lanternfall.state, day = 7200; const D = Math.round(s.tick / 1) || 0;
    s.story.worst = { tick: s.tick, night: true, hit: true, lord: 'hammer', edge: 1, band: 20, size: 24, siege: 0, great: false, people: 11, taken: 2, soldiers: 5, buildings: 4, burnt: 4, walls: 3, gate: 1, kills: 9, fell: false };
    s.general.kills = 43; s.story.general = { fights: 7, fell: 1 }; s.stats.raidsSurvived = 11; s.story.won = s.tick;
    s.story.lords.forEach((l) => Object.assign(l, l.id === 'hammer' ? { came: 3, taken: 1 } : { came: 2 }));
    s.warlords.find((w) => w.id === 'hammer').at = 'held'; s.warlords.find((w) => w.id === 'rider').beaten = true;
    s.outcome = 'won'; })()`);
  check(await until(`!document.querySelector('.over').hidden`), 'the end screen');
  await shot('0-end');
  await js(`[...document.querySelectorAll('.over button')].find((b) => /story/.test(b.textContent)).click()`);
  for (let i = 1; i <= 5; i++) {
    const t0 = Date.now();
    check(await until(`document.querySelector('.story-said').textContent === '${i} of 5' && document.querySelector('.story-scene canvas').classList.contains('drawn')`, 8), `page ${i} drawn (${Date.now() - t0} ms)`);
    await sleep(0.35);
    // The words end above the buttons, and nothing is wider than its place.
    check(await js(`(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(); const t = r('.story-text'), f = r('.story-foot'), h = r('.story h2'), p = r('.story-scene'); return t.bottom <= f.top + 1 && h.bottom <= t.top + 2 && p.bottom <= h.top + 1 && [...document.querySelectorAll('.story *')].every((e) => e.scrollWidth <= e.clientWidth + 2 || !e.clientWidth); })()`), `page ${i} fits`);
    await shot(`${i}`);
    if (i < 5) await (i % 2 ? key('ArrowRight') : js(`[...document.querySelectorAll('.story-foot button')].find((b) => b.textContent === 'Next').click()`));
  }
  await js(`[...document.querySelectorAll('.story-foot button')].find((b) => /Save/.test(b.textContent)).click()`);
  check(await until(`/^Saved as/.test(document.querySelector('.story-said').textContent)`, 10), 'says it is saved');
  await sleep(1);
  check(existsSync(out) && readdirSync(out).some((f) => f.endsWith('.png')), `the picture is on disk: ${readdirSync(out).filter((f) => f.endsWith('.png')).join(', ')}`);
  await key('Escape');
  check(await js(`!document.querySelector('.story') && !document.querySelector('.over').hidden && /story/.test(document.activeElement.textContent)`), 'Escape goes back to the end screen');
  check(errors.length === 0, `no errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
  await send('Browser.close');
} finally {
  chrome.kill();
}
process.exitCode = bad ? 1 : 0;
