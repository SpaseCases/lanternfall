// 13b. Runs tools/frame-bench.js by itself in Chrome (4x CPU slowdown, 1280x800 at pixel ratio 2) against the preview build, `town45.json` in dist/.
//   node tools/bench.mjs [siege,pan,eyes,wall,edits,quality,season,raze] [--q=medium] [--port=4180] [--town=town45.json] [--calls | --draw | --profile [--under=name:line]]
// --profile: also what the frames' time went on, by function (build with `npx vite build --minify false` for names).
// --draw: instead of timing play, the ms one draw of a still frame takes (sim paused), three times over, from above and through his eyes.
// --calls: instead of timing, what the draw calls of one frame go on, by mesh, shadows apart (from above, then through the general's eyes).
// Playwright isn't a dependency of the game: it is taken from npx's cache, where the Playwright MCP server keeps it.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
/** Self and whole time by function, in % of the time that wasn't idle. */
function report(p) {
  const by = new Map(p.nodes.map((n) => [n.id, { n, self: 0, up: null }]));
  for (const n of p.nodes) for (const c of n.children ?? []) by.get(c).up = by.get(n.id);
  p.samples.forEach((id, i) => (by.get(id).self += p.timeDeltas[i]));
  const name = (x) => { const f = x.n.callFrame; return `${f.functionName || '(anon)'}:${f.lineNumber + 1}`; }, self = {}, whole = {};
  // The longest frames, and what each did.
  const inFrame = new Map(); for (const x of by.values()) { let u = x; while (u && u.n.callFrame.functionName !== 'frame') u = u.up; inFrame.set(x.n.id, !!u); }
  const runs = []; let run = null, gap = 0, at = 0;
  p.samples.forEach((id, i) => {
    const dt = p.timeDeltas[i + 1] ?? 0; at += p.timeDeltas[i];
    if (inFrame.get(id)) { if (!run || gap) runs.push((run = { at, us: 0, t: {} })); gap = 0; run.us += dt; const seen = new Set(); for (let u = by.get(id); u; u = u.up) { const k = `${u.n.callFrame.functionName || '(anon)'}:${u.n.callFrame.lineNumber + 1}`; if (!seen.has(k)) { seen.add(k); run.t[k] = (run.t[k] ?? 0) + dt; } } }
    else if (!/garbage/.test(by.get(id).n.callFrame.functionName)) gap = 1;
  });
  for (const r of runs.sort((a, b) => b.us - a.us).slice(0, 16)) console.log(`frame at ${(r.at / 1e6).toFixed(1)}s, ${(r.us / 1000).toFixed(0)} ms:`, Object.entries(r.t).sort((a, b) => b[1] - a[1]).filter(([k, v]) => v > r.us * 0.07).slice(2, 22).map(([k, v]) => `${k} ${(v / 1000).toFixed(0)}`).join(' | '));
  // Long work outside them (key presses, sound, files arriving).
  let from = 0, t = {}, len = 0; at = 0;
  const end = () => { if (len > 25000) console.log(`outside a frame at ${(from / 1e6).toFixed(1)}s, ${(len / 1000).toFixed(0)} ms:`, Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${(v / 1000).toFixed(0)}`).join(' | ')); t = {}; len = 0; };
  p.samples.forEach((id, i) => { at += p.timeDeltas[i]; const f = by.get(id).n.callFrame.functionName; if (inFrame.get(id) || f === '(idle)') return end(); if (!len) from = at; const dt = p.timeDeltas[i + 1] ?? 0; len += dt; for (let u = by.get(id); u; u = u.up) { const k = `${u.n.callFrame.functionName || '(anon)'}:${u.n.callFrame.lineNumber + 1}`; t[k] = (t[k] ?? 0) + dt; } });
  let busy = 0;
  for (const x of by.values()) {
    if (/^\((idle|program|root)\)/.test(name(x))) continue;
    busy += x.self; self[name(x)] = (self[name(x)] ?? 0) + x.self;
    const seen = new Set(); for (let u = x; u; u = u.up) if (!seen.has(name(u))) { seen.add(name(u)); whole[name(u)] = (whole[name(u)] ?? 0) + x.self; }
  }
  // --under=update:123 what one function (name, or name:line) calls itself, whole time, then everything beneath it; as shares of everything.
  const under = process.argv.find((a) => a.startsWith('--under='))?.slice(8);
  if (under) {
    const t = {}, own = {};
    for (const x of by.values()) { const seen = new Set(); for (let u = x; u; u = u.up) { if (name(u) === under || u.n.callFrame.functionName === under) { for (const k of seen) t[k] = (t[k] ?? 0) + x.self; const k = [...seen].at(-1) ?? '(self)'; own[k] = (own[k] ?? 0) + x.self; break; } seen.add(name(u)); } }
    console.log(`${under} calls`, Object.entries(own).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${k} ${((v / busy) * 100).toFixed(1)}`).join(' | '));
    console.log(`under ${under}`, Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, 50).map(([k, v]) => `${k} ${((v / busy) * 100).toFixed(1)}`).join(' | '));
  }
  for (const [what, t] of [['self', self], ['whole', whole]]) console.log(what, Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, 45).map(([k, v]) => `${k} ${((v / busy) * 100).toFixed(1)}`).join(' | '));
}
const npx = join(process.env.LOCALAPPDATA ?? join(homedir(), '.npm'), process.env.LOCALAPPDATA ? 'npm-cache/_npx' : '_npx');
const at = readdirSync(npx).map((d) => join(npx, d, 'node_modules/playwright')).find((d) => existsSync(d));
if (!at) throw new Error('no Playwright in ' + npx);
const { chromium } = createRequire(import.meta.url)(at);
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const plan = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'siege,pan,eyes,wall').split(',');
const q = arg('q', 'medium'), port = arg('port', '4180'), town = arg('town', 'town45.json');
const t0 = Date.now(), say = (what) => console.error(`${((Date.now() - t0) / 1000).toFixed(1)}s ${what}`);
// (The flags: a window behind others would otherwise get no frames.)
const browser = await chromium.launch({ channel: 'chrome', headless: false, timeout: 20000, args: ['--window-size=1320,940', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-features=CalculateNativeWinOcclusion'] });
say('browser open');
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 })).newPage();
page.on('pageerror', (e) => console.log('page error:', e.message));
// What the game's own frame code takes, apart from the screen's rhythm: `work` in the results.
await page.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.__work = []; window.requestAnimationFrame = (f) => raf((t) => { const a = performance.now(); f(t); window.__work.push(performance.now() - a); }); });
await page.goto(`http://localhost:${port}/?seed=1&house=frontier&quality=${q}`);
await page.waitForFunction(() => !!window.__lanternfall, null, { timeout: 25000 });
await page.waitForTimeout(5000); // the bodies and shaders still on their way
say('game loaded');
try {
  if (process.argv.includes('--calls')) {
    console.log(JSON.stringify(await page.evaluate(async ([q, town]) => {
      const h = window.__lanternfall, wait = (ms) => new Promise((r) => setTimeout(r, ms));
      h.setQuality(q); await h.openTown(town); await wait(6000);
      const count = () => new Promise((done) => {
        const n = {}, undo = [];
        const name = (o) => { const m = Array.isArray(o.material) ? o.material[0] : o.material; return `${o.name || o.parent?.name || ''}|${o.type}|${m?.type}|${m?.name || ''}|v${o.geometry?.attributes?.position?.count}`; };
        h.scene.traverse((o) => { if (!o.isMesh && !o.isPoints && !o.isLine) return;
          for (const [k, w] of [['onBeforeRender', 'main'], ['onBeforeShadow', 'shadow']]) { const was = o[k]; o[k] = function (...a) { const id = name(o); (n[id] ??= { main: 0, shadow: 0, inst: 0 })[w]++; n[id].inst += o.count ?? 1; return was.apply(this, a); }; undo.push([o, k, was]); } });
        requestAnimationFrame(() => requestAnimationFrame(() => { for (const [o, k, was] of undo) o[k] = was; done(n); }));
      });
      const above = await count(), a = h.stats().drawCalls; h.firstPerson(true); await wait(3000); const eyes = await count(), b = h.stats().drawCalls;
      return { above, a, eyes, b, tally: h.shadowTally };
    }, [q, town])));
  } else if (process.argv.includes('--draw')) {
    await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
    console.log(JSON.stringify(await page.evaluate(async ([q, town]) => {
      const h = window.__lanternfall, wait = (ms) => new Promise((r) => setTimeout(r, ms)), R = {};
      h.setQuality(q); await h.openTown(town); await wait(8000); h.pause(true);
      const each = (n) => new Promise((done) => { h.drawTimes(n); let k = 0, t0 = 0; const f = (t) => { if (++k === 5) t0 = t; if (k === 30) done((t - t0) / 25); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
      const lot = async (name) => { const t = []; for (let i = 0; i < 3; i++) t.push(+((await each(8) - await each(2)) / 6).toFixed(2)); h.drawTimes(1); await wait(300); R[name] = t.join(' '); R[name + ' calls'] = h.stats().drawCalls; };
      await wait(1500); await lot('above'); h.pause(false); h.firstPerson(true); await wait(3000); h.pause(true); await wait(1500); await lot('eyes');
      return R;
    }, [q, town]), null, 1));
  } else {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.exposeFunction('__cpu', (rate) => cdp.send('Emulation.setCPUThrottlingRate', { rate }).then(() => {}));
    const profile = process.argv.includes('--profile');
    if (profile) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); }
    await page.evaluate(([plan, q, town]) => { window.__plan = plan; window.__q = q; window.__town = town; }, [plan, q, town]);
        // Shaders set up while the game runs: each is a long frame.
    await page.evaluate(() => { const h = window.__lanternfall, seen = new Set(), t0 = performance.now(); window.__shaders = [];
      const look = () => { for (const p of h.programs?.() ?? []) if (!seen.has(p.id)) { seen.add(p.id); if (performance.now() - t0 > 500) window.__shaders.push(`${((performance.now() - t0) / 1000).toFixed(1)}s ${p.name || p.type} ${p.cacheKey.replace(/[\s\S]*?(MeshLambert|MeshDepth|MeshBasic|physical|lambert|depth|basic)/, '$1').replace(/\s+/g, ' ').slice(-150)}`); } requestAnimationFrame(look); }; look(); });
    await page.evaluate(`(${readFileSync(new URL('./frame-bench.js', import.meta.url), 'utf8').replace(/^(\/\/.*\r?\n)+/, '')})()`);
    // (The town opening and settling isn't profiled.)
    if (profile) { await page.waitForFunction(() => window.__ready, null, { timeout: 60000, polling: 100 }); await cdp.send('Profiler.start'); }
    await page.waitForFunction(() => window.__res?.done, null, { timeout: 400000, polling: 1000 });
    if (profile) report((await cdp.send('Profiler.stop')).profile);
    console.log(JSON.stringify(await page.evaluate(() => ({ gpu: window.__lanternfall.gpuName(), shaders: window.__shaders, ...window.__res, long: window.__loaf.slice(Math.max(0, window.__loaf.findIndex((l) => l.startsWith('--')))) })), null, 1));
  }
} finally { await browser.close(); }
