// 11a. Playwright MCP snippet (browser_run_code_unsafe filename=tools/light-shots.js): the light by the hour, on
// the preview build (`npm run preview`, port 4180) at 1280×800, pixel ratio 2. A bot town grown to its third
// year (kept in the page between runs), then the same views each time, as JPEGs in `milestones/11a-shots/`.
// Set `window.__shots = { tag, out: <absolute folder>, only: ["dawn", ...], quality, look, port }` in the page first; without it: tag "now", all views.
// Returns stats per view, and the sim's state hash.
async (page) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 2, mobile: false });
  const cfg = (await page.evaluate(() => window.__shots).catch(() => null)) ?? {};
  await page.goto(`http://localhost:${cfg.port ?? 4180}/?seed=1&house=frontier`);
  await page.waitForFunction(() => !!window.__lanternfall, null, { timeout: 60000 });
  await page.addStyleTag({ content: 'body *:not(canvas):not(:has(canvas)) { visibility: hidden !important; }' });
  const at = await page.evaluate(() => {
    const h = window.__lanternfall;
    h.botTown(1, 26);
    const s = h.state, T = 2;
    const mid = (k) => { const b = s.buildings.find((b) => b.kind === k); return b ? [(b.x + 1.5) * T, (b.y + 1.5) * T] : null; };
    const kinds = {};
    for (const b of s.buildings) kinds[b.kind] = (kinds[b.kind] ?? 0) + 1;
    return { keep: mid('keep'), kinds, hash: h.hash(), fords: h.landSpots() };
  });
  const [kx, kz] = at.keep;
  const V = {
    noon: { hour: 12, season: 'summer', pose: { tx: kx, tz: kz, yaw: 0.55, pitch: 0.92, dist: 62 } },
    golden: { hour: 17.4, season: 'summer', pose: { tx: kx, tz: kz, yaw: 0.55, pitch: 0.6, dist: 62 } },
    night: { hour: 23, season: 'summer', pose: { tx: kx, tz: kz, yaw: 0.55, pitch: 0.92, dist: 62 } },
    dawn: { hour: 6.8, season: 'spring', pose: { tx: kx, tz: kz + 8, yaw: -1.3, pitch: 0.16, dist: 40 } },
    street: { hour: 14, season: 'summer', pose: { tx: kx + 1, tz: kz + 12, yaw: 0.35, pitch: 0.12, dist: 15 } },
    streetnight: { hour: 21, season: 'summer', pose: { tx: kx + 1, tz: kz + 12, yaw: 0.35, pitch: 0.12, dist: 15 } },
    river: { hour: 17.2, season: 'autumn', river: true, pose: { pitch: 0.2, dist: 34 } },
    mirror: { hour: 16.6, season: 'autumn', river: true, pose: { yaw: 2.2, pitch: 0.1, dist: 22 } },
    beams: { hour: 17.2, season: 'summer', pose: { tx: kx - 22, tz: kz + 34, yaw: 2.2, pitch: 0.02, dist: 14 } },
    rain: { hour: 13, season: 'spring', weather: 'storm', pose: { tx: kx, tz: kz, yaw: 0.55, pitch: 0.5, dist: 50 } },
    snow: { hour: 9, season: 'winter', weather: 'snow', pose: { tx: kx, tz: kz, yaw: 0.55, pitch: 0.6, dist: 55 } },
    raid: { hour: 1, season: 'autumn', raid: true, pose: { tx: kx + 34, tz: kz + 22, yaw: 0.55, pitch: 0.7, dist: 34 } },
  };
  const out = { hash: at.hash, kinds: at.kinds, views: {} };
  await page.evaluate(({ q, look }) => { const h = window.__lanternfall; h.setQuality(q ?? 'medium'); if (look) return h.setLook(look).then(() => 0); }, { q: cfg.quality, look: cfg.look });
  for (const [name, v] of Object.entries(V)) {
    if (cfg.only && !cfg.only.includes(name)) continue;
    await page.evaluate(async ({ v }) => {
      const h = window.__lanternfall;
      h.pause(true);
      const pose = { ...v.pose };
      if (v.raid) {
        // Drawn only, so the sim's state stays as it was: 24 raiders on dark ground past the last houses.
        h.crowdTest(24, { kind: 'raider', x: pose.tx, z: pose.tz, spacing: 2.4 });
      }
      if (v.river) {
        const f = h.landSpots();
        const p = f?.fords?.[0];
        if (p) { pose.tx = p.x ?? p[0]; pose.tz = p.z ?? p[1]; pose.yaw ??= 0.8; }
      }
      h.viewSeason(v.season);
      h.viewWeather(v.weather ?? 'clear');
      h.viewClock(v.hour);
      h.camPose(pose);
    }, { v });
    await page.waitForTimeout(1500);
    out.views[name] = await page.evaluate(() => { const s = window.__lanternfall.stats(); return { gpu: s.gpuMs, js: s.workMs, avg: s.avgMs, draws: s.drawCalls, tris: s.triangles }; });
    await page.screenshot({ path: `${cfg.out ?? "milestones/11a-shots"}/${cfg.tag ?? 'now'}-${name}.jpg`, type: 'jpeg', quality: 80 });
  }
  return JSON.stringify(out);
}
