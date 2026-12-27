// 19. Playwright MCP snippet (browser_run_code_unsafe filename=tools/falling-shots.js) on the preview build (port 4180): six frames
// each of a drop, both collapses, a falling tree and a road, into milestones/19-shots/falling.jpg. Needs `town45.json` in dist/
// (`tick-times --grow`). About 40 s.
async (page) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 2, mobile: false });
  await page.goto('http://localhost:4180/?seed=1&house=frontier&quality=high');
  await page.waitForFunction(() => !!window.__lanternfall, null, { timeout: 60000 });
  const log = await page.evaluate(async () => {
  const h = window.__lanternfall, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const raf = () => new Promise((r) => requestAnimationFrame(r));
  await h.openTown('town45.json'); await wait(2500);
  h.pause(false); h.setSpeed(0.25); h.viewClock(13); h.viewWeather('clear');
  const S = h.state, view = document.getElementById('view'), T = 2, rows = [], log = [];
  const W = 400, H = 300;
  const strip = async (name, x, z, dist, times, go) => {
    h.camPose({ tx: x, tz: z, yaw: 0.6, pitch: 0.75, dist }); await wait(500);
    const row = []; await raf(); go(); let t = 0, last = performance.now(), i = 0;
    while (i < times.length) {
      await raf(); const n = performance.now(); t += Math.min(0.1, (n - last) / 1000) * 0.25; last = n;
      if (t >= times[i]) { const c = document.createElement('canvas'); c.width = W; c.height = H; const k = Math.min(view.width / W, view.height / H) * 0.42; c.getContext('2d').drawImage(view, (view.width - W * k) / 2, (view.height - H * k) / 2, W * k, H * k, 0, 0, W, H); row.push(c); i++; }
    }
    rows.push([name, row]); log.push(name);
  };
  const size = { house: 2 }, mid = (b, n) => [(b.x + n / 2) * T, (b.y + n / 2) * T];
  const keep = S.buildings.find((b) => b.kind === 'keep'), houses = S.buildings.filter((b) => b.kind === 'house' && b.work === 0);
  S.wood = S.stone = S.gold = 5000; S.waiting.length = 0;
  const times = [0.12, 0.35, 0.7, 1.1, 1.6, 2.4];
  { // a drop: try spots round the keep
    const have = new Set(S.buildings.map((b) => b.id)); let at = null;
    const g = (x, y) => S.grid[y * 384 + x];
    const roads = new Set(S.roads);
    out: for (const r of S.roads) { const x = r % 384, y = (r - x) / 384; for (const [dx, dy] of [[1, 0], [-2, 0], [0, 1], [0, -2]]) { let ok = true; for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) if (g(x + dx + a, y + dy + b) || roads.has((y + dy + b) * 384 + x + dx + a)) ok = false; if (ok) { at = [x + dx, y + dy]; break out; } } }
    await strip('house put down', (at[0] + 1) * T, (at[1] + 1) * T, 30, [0.1, 0.25, 0.33, 0.6, 1, 1.5], () => h.cmd({ t: 'build', kind: 'house', x: at[0], y: at[1] }));
  }
  { const [x, z] = mid(houses[0], 2); await strip('taken down', x, z, 30, times, () => h.cmd({ t: 'demolish', x: houses[0].x, y: houses[0].y })); }
  { const b = houses[1], [x, z] = mid(b, 2); await strip('destroyed', x, z, 30, times, () => { S.buildings = S.buildings.filter((o) => o !== b); b.hp = 0; for (let k = 0; k < S.grid.length; k++) if (S.grid[k] === b.id) S.grid[k] = 0; S.gridRev++; }); }
  { // trees near the keep
    const k = S.nodes.findIndex((n) => n.kind === 'tree' && n.left > 0 && !n.sap && Math.hypot(n.t % 384 - keep.x, Math.floor(n.t / 384) - keep.y) < 34 && !S.grid[n.t]);
    const n = S.nodes[k]; await strip('tree felled', (n.t % 384 + 0.5) * T, (Math.floor(n.t / 384) + 0.5) * T, 34, [0.1, 0.7, 1.0, 1.3, 2.5, 7.0], () => { n.left = 0; n.grow = 20000; S.nodeRev++; }); }
  { const r = S.roads[S.roads.length >> 1], x = r % 384, y = (r - x) / 384; const line = S.roads.filter((t) => Math.abs(t % 384 - x) < 4 && Math.abs(Math.floor(t / 384) - y) < 4); await strip('road taken up', x * T, y * T, 26, [0.05, 0.15, 0.25, 0.4, 0.6, 1.2], () => { S.roads = S.roads.filter((t) => !line.includes(t)); S.roadRev++; });
    await strip('road laid', x * T, y * T, 26, [0.05, 0.15, 0.25, 0.4, 0.6, 1.2], () => { S.roads = [...S.roads, ...line].sort((a, b) => a - b); S.roadRev++; }); }
  const out = document.createElement('canvas'); out.width = W * 6; out.height = H * rows.length; const c = out.getContext('2d'); c.font = '22px sans-serif';
  rows.forEach(([name, row], j) => { row.forEach((f, i) => c.drawImage(f, i * W, j * H)); c.fillStyle = '#000a'; c.fillRect(0, j * H, 190, 32); c.fillStyle = '#fff'; c.fillText(name, 8, j * H + 24); });
  out.id = 'sheet19'; out.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;width:1200px'; document.body.append(out);
  return log;
});
  await page.locator('#sheet19').screenshot({ path: 'milestones/19-shots/falling.jpg', type: 'jpeg', quality: 85 });
  return log;
}
