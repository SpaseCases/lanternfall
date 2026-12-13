// M3 crowd benchmark, run inside the game page (chrome-devtools evaluate_script with
// sourcePath, after emulate cpuThrottlingRate 4 and viewport 1280x800x2, on `npm run preview`).
// Set window.__benchLooks (e.g. ['pixel']) to run some looks only. Render-only: it uses
// the crowdTest hook (no sim units), the test town at midday, the overhead camera.
async () => {
  const L = window.__lanternfall;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const looks = window.__benchLooks ?? L.looks;
  const counts = window.__benchCounts ?? [0, 250, 500, 1000, 2000];
  L.loadTown('test', 1);
  L.step(30 * 40);
  L.pause(true);
  L.viewClock(12);
  L.camPose('overhead');
  const rows = [];
  for (const look of looks) {
    await L.setLook(look);
    for (const n of counts) {
      L.crowdTest(n, { kind: 'barbarian', spacing: 1.25 });
      await wait(1500);
      await wait(4500);
      const s = L.stats();
      rows.push({ look, n, gpu: s.gpuMs, dpr: s.pixelRatio, fps: s.fps, avg: s.avgMs, p95: s.p95Ms, worst: s.worstMs, js: s.workMs, draws: s.drawCalls, tris: s.triangles, crowdTris: s.crowdTriangles, px: s.pixelsShaded, frames: s.frames });
    }
  }
  L.crowdTest(0);
  return rows.map((r) => Object.values(r).join('\t')).join('\n');
};
