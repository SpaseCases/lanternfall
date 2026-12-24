// Playwright MCP snippet (browser_run_code_unsafe filename=tools/perf-pass.js): the production build at
// 1280×800, pixel ratio 2, 4× CPU slowdown, seed 1, empty town. Per quality: frame time, GPU ms,
// triangles and draws at the default view and at the whole valley (6d); on High also while the
// camera pans 300 m and zooms out to the whole valley and back (p95 and worst count there).
// Start `npm run preview` (port 4180) first.
async (page) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 2, mobile: false });
  await page.goto('http://localhost:4180/?seed=1&house=frontier');
  await page.waitForFunction(() => !!window.__lanternfall, null, { timeout: 60000 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const read = () => page.evaluate(() => {
    const s = window.__lanternfall.stats();
    return { avg: s.avgMs, p95: s.p95Ms, worst: s.worstMs, js: s.workMs, gpu: s.gpuMs, draws: s.drawCalls, tris: s.triangles };
  });
  const out = {};
  for (const q of ['low', 'medium', 'high']) {
    await page.evaluate((q) => { const h = window.__lanternfall; h.setQuality(q); h.camPose('overhead'); }, q);
    await page.waitForTimeout(5000);
    out[q] = await read();
    await page.evaluate(() => window.__lanternfall.camPose({ tx: 384, tz: 420, yaw: 0, pitch: 0.95, dist: 820 }));
    await page.waitForTimeout(5000);
    out[q + 'Whole'] = await read();
  }
  // Moving (High): a 300 m pan at the default zoom, then out to the whole valley and back, over ~8 s.
  await page.evaluate(() => {
    const h = window.__lanternfall;
    h.camPose('overhead');
    const t0 = performance.now();
    let last = t0;
    window.__perfMove = [];
    const tick = () => {
      const now = performance.now();
      window.__perfMove.push(now - last);
      last = now;
      const t = (now - t0) / 1000;
      if (t > 8) return;
      const pan = Math.min(1, t / 4);
      const zoom = t < 4 ? 0 : Math.sin(((t - 4) / 4) * Math.PI);
      h.camPose({ tx: 384 - 150 + pan * 300, tz: 388, yaw: 0.55, pitch: 0.92, dist: 62 + zoom * 760 });
      requestAnimationFrame(tick);
    };
    tick();
  });
  await page.waitForTimeout(8200);
  out.highMoving = await page.evaluate(() => {
    const d = window.__perfMove.slice(1).sort((a, b) => a - b);
    const avg = d.reduce((a, b) => a + b, 0) / d.length;
    return { frames: d.length, avg: +avg.toFixed(2), p95: +d[Math.floor(d.length * 0.95)].toFixed(2), p99: +d[Math.floor(d.length * 0.99)].toFixed(2), worst: +d[d.length - 1].toFixed(2), over16: d.filter((x) => x > 16.7).length };
  });
  out.memory = await page.evaluate(() => window.__lanternfall.memory());
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  return JSON.stringify(out);
}
