// From ski-game (Park Laps) src/ui/fps.ts (2026-12-13), cut down for Lanternfall M1:
// fps, average, 95th percentile and worst frame over the last RING frames,
// plus draw calls. It stores one number per frame in a fixed ring and
// redraws its text twice a second, so it allocates nothing per frame.
// `stats()` is what the dev hook reads for the browser performance check.

const RING = 240;

export interface FrameStats {
  fps: number;
  avgMs: number;
  p95Ms: number;
  worstMs: number;
  frames: number;
  simMs: number;
  workMs: number;
}

export interface FpsMeter {
  frame(frameTime: number, simMs: number, workMs: number): void;
  setInfo(info: { render: { calls: number; triangles: number } }): void;
  setVisible(on: boolean): void;
  stats(): FrameStats;
}

export function mountFpsMeter(hud: HTMLElement): FpsMeter {
  const el = document.createElement('div');
  el.className = 'fps';
  hud.appendChild(el);
  const ring = new Float32Array(RING);
  const simRing = new Float32Array(RING);
  const workRing = new Float32Array(RING);
  const sorted = new Float32Array(RING);
  let head = 0;
  let filled = 0;
  let total = 0;
  let sinceText = 0;
  let info: { render: { calls: number; triangles: number } } | null = null;

  const stats = (): FrameStats => {
    if (filled === 0) return { fps: 0, avgMs: 0, p95Ms: 0, worstMs: 0, frames: total, simMs: 0, workMs: 0 };
    let sum = 0;
    let worst = 0;
    let simSum = 0;
    let workSum = 0;
    for (let i = 0; i < filled; i++) {
      const v = ring[i]!;
      sum += v;
      simSum += simRing[i]!;
      workSum += workRing[i]!;
      if (v > worst) worst = v;
      sorted[i] = v;
    }
    const part = sorted.subarray(0, filled).sort();
    const avg = sum / filled;
    return {
      fps: Math.round(1000 / avg),
      avgMs: +avg.toFixed(2),
      p95Ms: +part[Math.min(filled - 1, Math.floor(filled * 0.95))]!.toFixed(2),
      worstMs: +worst.toFixed(2),
      frames: total,
      simMs: +(simSum / filled).toFixed(2),
      workMs: +(workSum / filled).toFixed(2),
    };
  };

  return {
    frame(frameTime, simMs, workMs) {
      ring[head] = frameTime * 1000;
      simRing[head] = simMs;
      workRing[head] = workMs;
      head = (head + 1) % RING;
      if (filled < RING) filled++;
      total++;
      sinceText += frameTime;
      if (sinceText >= 0.5 && !el.hidden) {
        sinceText = 0;
        const s = stats();
        el.textContent = `${s.fps} fps · p95 ${s.p95Ms.toFixed(1)} ms · js ${s.workMs.toFixed(1)} ms${info ? ` · ${info.render.calls} draws` : ''}`;
      }
    },
    setInfo(i) {
      info = i;
    },
    setVisible(on) {
      el.hidden = !on;
    },
    stats,
  };
}
