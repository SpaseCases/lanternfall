// 13. Frame times on the production build (`npm run preview`, `?seed=1&house=frontier`): chrome-devtools
// `evaluate_script` with `sourcePath: tools/frame-bench.js`, under `emulate` (4x CPU, 1280x800x2).
// A real town: `await __lanternfall.openTown("town45.json")` (from `tick-times --grow`, copied into dist/).
// Set `window.__bench = { secs: 10 }` first. Every frame's gap and its work (rAF start to the end of the callbacks) for
// `secs` seconds of what is on screen. Prints percentiles, frames over 16.7 / 33 / 50 ms and the stats hook's numbers.
async () => {
  const { secs = 10 } = window.__bench ?? {};
  const gaps = [];
  const at = [];
  await new Promise((done) => {
    let last = 0, t0 = 0;
    const f = (now) => {
      if (last) { gaps.push(now - last); at.push(now - t0); } else t0 = now;
      last = now;
      if (now - t0 < secs * 1000) requestAnimationFrame(f); else done();
    };
    requestAnimationFrame(f);
  });
  const s = [...gaps].sort((a, b) => a - b);
  const q = (p) => +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1);
  const over = (ms) => gaps.filter((g) => g > ms).length;
  const st = window.__lanternfall.stats();
  return {
    frames: s.length, avg: +(gaps.reduce((a, b) => a + b, 0) / s.length).toFixed(1), p50: q(0.5), p95: q(0.95), p99: q(0.99), worst: q(1),
    over17: over(17.5), over33: over(33.4), over50: over(50),
    slow: gaps.map((g, i) => [Math.round(at[i]), Math.round(g)]).filter((x) => x[1] > 33).slice(0, 24).map((x) => x.join(':')).join(' '),
    js: st.workMs, sim: st.simMs, gpu: st.gpuMs, draws: st.drawCalls, tris: st.triangles, crowd: st.crowdTriangles, raiders: st.raiders, villagers: st.villagers, buildings: st.buildings,
  };
}
