// 27: plays the opening in headless Chromes of its own on a running build, several checks side by side.
// node tools/opening-check.ts <out folder> [port 4180] [jobs: play,slow,key,click,again,look]
//   play: a picture 3 s into each of the six, then the town's first seconds.  slow: frame gaps at 4x CPU slowdown.
//   key, click: skipped in the third picture.  again: not shown twice, but shown from the title.

import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out = resolve(process.argv[2] ?? 'opening-check');
const URL_ = `http://localhost:${process.argv[3] ?? 4180}/`;
const jobs = (process.argv[4] ?? 'play,slow,key,click,again').split(',');
mkdirSync(out, { recursive: true });
const sleep = (s: number): Promise<void> => new Promise((r) => setTimeout(r, s * 1000));

interface Page { js(code: string): Promise<any>; send(m: string, p?: object): Promise<any>; shot(name: string): Promise<void>; errors: string[] }
async function open(job: string, i: number, act: (p: Page) => Promise<unknown>): Promise<void> {
  const port = 9340 + i;
  const chrome = spawn(CHROME, ['--headless=new', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'opening-'))}`, `--remote-debugging-port=${port}`, '--no-first-run', '--mute-audio', '--window-size=1280,800', 'about:blank'], { stdio: 'ignore' });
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
      else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) errors.push(m.params.args.map((a: any) => a.value ?? a.description).join(' '));
    };
    const send = (method: string, params: object = {}): Promise<any> => new Promise((r) => { waits.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
    const js = async (expression: string): Promise<any> => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result?.value; };
    const shot = async (name: string): Promise<void> => writeFileSync(join(out, `${name}.jpg`), Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 86 })).data, 'base64'));
    await send('Runtime.enable'); await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: job === 'slow' ? 2 : 1, mobile: false });
    await send('Page.navigate', { url: URL_ });
    const got = await act({ js, send, shot, errors });
    console.log(`${job}: ${JSON.stringify(got)}${errors.length ? `  ERRORS ${[...new Set(errors)].join(' | ').slice(0, 600)}` : ''}`);
    ws.close();
  } catch (e) { console.log(`${job}: FAILED ${e instanceof Error ? e.message : e}`); process.exitCode = 1; } finally { chrome.kill(); }
}
const until = async (p: Page, test: string, s = 60): Promise<number> => { const t = Date.now(); while (!(await p.js(`!!(${test})`))) { if (Date.now() - t > s * 1000) throw new Error(`never: ${test}`); await sleep(0.05); } return (Date.now() - t) / 1000; };
const press = async (p: Page, words: string): Promise<void> => { const find = `[...document.querySelectorAll('button')].find((b) => b.textContent.startsWith(${JSON.stringify(words)}))`; await until(p, find); await p.js(`${find}.click()`); };
const found = async (p: Page): Promise<void> => { await press(p, 'Found a town'); await press(p, 'Choose '); await press(p, 'Found the town'); };
const words = (w: string): string => `document.querySelector('.opening .pic.on:last-of-type .words')?.textContent.startsWith(${JSON.stringify(w)})`;
const LINES = ['In the winter', 'The gate', 'One general', 'They walked', 'Over the', 'And here'];
const town = 'window.__lanternfall?.state';

const skip = (how: 'key' | 'click') => async (p: Page): Promise<unknown> => {
  await found(p); await until(p, words('One general')); await sleep(0.5);
  if (how === 'key') await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'x', code: 'KeyX', windowsVirtualKeyCode: 88 });
  else for (const type of ['mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type, x: 640, y: 400, button: 'left', clickCount: 1 });
  const left = await until(p, `!document.querySelector('.opening:not(.leaves)')`, 5);
  await until(p, `document.querySelector('.founding') || ${town}`, 5);
  await until(p, town);
  return { skippedIn: left, seen: await p.js(`localStorage.getItem('lanternfall.opening')`) };
};
const ACTS: Record<string, (p: Page) => Promise<unknown>> = {
  key: skip('key'), click: skip('click'),
  async play(p) {
    await found(p);
    const at: number[] = [], t = Date.now();
    for (const [i, w] of LINES.entries()) { await until(p, words(w)); at.push(+((Date.now() - t) / 1000).toFixed(1)); await sleep(3); await p.shot(`${i + 1}`); }
    await until(p, `!document.querySelector('.opening:not(.leaves)')`);
    const ended = +((Date.now() - t) / 1000).toFixed(1);
    await until(p, town); await sleep(1); await p.shot('town-start'); await sleep(13); await p.shot('town-after');
    return { at, ended };
  },
  async slow(p) {
    await p.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await press(p, 'Watch the opening');
    await p.js(`(() => { window.gaps = []; let a = performance.now(); const f = (n) => { const w = [...document.querySelectorAll('.opening .words')].at(-1)?.textContent.slice(0, 12); gaps.push([n - a, w]); a = n; if (document.querySelector('.opening')) requestAnimationFrame(f); else window.done = true; }; requestAnimationFrame(f); })()`);
    await until(p, 'window.done', 60);
    return p.js(`(() => { const g = gaps.slice(2), s = g.map((x) => x[0]).sort((a, b) => a - b); return { frames: s.length, median: +s[s.length >> 1].toFixed(1), p95: +s[Math.floor(s.length * .95)].toFixed(1), over50: g.filter((x) => x[0] > 50).map((x) => [Math.round(x[0]), x[1]]) }; })()`);
  },
  async again(p) {
    await press(p, 'Watch the opening'); await until(p, words('In the winter')); await sleep(0.3);
    await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await until(p, `!document.querySelector('.opening')`, 5);
    const title = await p.js(`[...document.querySelectorAll('button')].map((b) => b.textContent)`);
    await found(p); await sleep(0.4);
    const twice = await p.js(`!!document.querySelector('.opening')`);
    await until(p, town);
    return { title, twice };
  },
  /** The town's first look alone, without the opening. */
  async look(p) {
    await p.js(`localStorage.setItem('lanternfall.opening', '1')`); await found(p); await until(p, town);
    for (const s of [1, 6, 14]) { await sleep(s === 1 ? 1 : s === 6 ? 5 : 8); await p.shot(`look-${s}`); }
    return p.js(`window.__lanternfall.state.tick`);
  },
};
// The slow one is measured alone, or the others would take its time.
const side = jobs.filter((j) => j !== 'slow');
await Promise.all(side.map((j, i) => open(j, i, ACTS[j]!)));
if (jobs.includes('slow')) await open('slow', 9, ACTS.slow!);
