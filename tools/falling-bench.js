// 19. Playwright snippet like tools/falling-shots.js, preview build, `town45.json` in dist/: the frames (ms) after ten houses are taken
// down, ten broken and ten trees cut at once, at 4x CPU slowdown, 1280x800x2, Medium. "one": a single house, for comparison. Run it alone. About 50 s.
async (page) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 2, mobile: false });
  await page.goto('http://localhost:4180/?seed=1&house=frontier&quality=medium');
  await page.waitForFunction(() => !!window.__lanternfall, null, { timeout: 60000 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  return page.evaluate(async () => {
    const h = window.__lanternfall, wait = (ms) => new Promise((r) => setTimeout(r, ms)), R = { gpu: h.gpuName() };
    await h.openTown('town45.json'); await wait(7000);
    const S = h.state, k = S.buildings.find((b) => b.kind === 'keep'); S.waiting.length = 0;
    S.units = S.units.filter((u) => !['raider', 'ram'].includes(u.kind)); S.raids = []; // the raid's path-finding makes long frames of its own
    h.pause(false); h.camPose('overhead'); await wait(2500);
    const run = (name, go) => new Promise((done) => {
      const g = []; let last = 0, t0 = 0;
      const f = (n) => { if (last) g.push(n - last); else { t0 = n; go(); } last = n; if (n - t0 < 5000) requestAnimationFrame(f); else { const s = [...g].sort((a, b) => b - a); R[name] = { worst: s.slice(0, 5).map(Math.round), avg: +(g.reduce((a, b) => a + b, 0) / g.length).toFixed(1), over50: g.filter((x) => x > 50).length }; done(); } };
      requestAnimationFrame(f);
    });
    const houses = () => S.buildings.filter((b) => b.kind !== 'keep' && b.kind !== 'lamp' && b.kind !== 'wall' && b.work === 0);
    await run('nothing', () => {});
    await run('one', () => { const b = houses()[0]; h.cmd({ t: 'demolish', x: b.x, y: b.y }); });
    await run('ten taken down', () => { for (const b of houses().slice(0, 10)) h.cmd({ t: 'demolish', x: b.x, y: b.y }); });
    await run('ten broken', () => { for (const b of houses().slice(0, 10)) { b.hp = 0; S.buildings = S.buildings.filter((o) => o !== b); for (let i = 0; i < S.grid.length; i++) if (S.grid[i] === b.id) S.grid[i] = 0; } S.gridRev++; });
    const near = S.nodes.filter((n) => n.kind === 'tree' && n.left > 0 && !n.sap).sort((a, b) => Math.hypot(a.t % 384 - k.x, a.t / 384 - k.y) - Math.hypot(b.t % 384 - k.x, b.t / 384 - k.y));
    await run('ten trees', () => { for (const n of near.slice(0, 10)) { n.left = 0; n.grow = 20000; } S.nodeRev++; });
    return R;
  });
}
