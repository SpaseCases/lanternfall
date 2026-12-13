// From ski-game (Park Laps) src/core/loop.ts (2026-12-13), adapted for Lanternfall:
// the rate and speed come in as arguments (no CONFIG/TUNING), and speed is
// the 1×/2×/3× game speed.

/** Advances the simulation by exactly one fixed tick. */
export type StepFn = () => void;

/**
 * Draws a frame. `alpha` (0..1) is how far real time has moved past the last
 * simulation step, for interpolating between the previous and current state.
 */
export type RenderFn = (alpha: number, frameTime: number) => void;

export interface LoopOptions {
  stepHz: number;
  /** Longest frame counted, in seconds (a stalled tab doesn't fast-forward the town). */
  maxFrameTime: number;
  paused: () => boolean;
  /** Game speed (1, 2 or 3): real time is scaled on its way into the accumulator, so the sim still steps at stepHz, just more often. */
  speed: () => number;
}

/** The last frame's own work in ms: `sim` is its steps, `work` steps plus render. */
export const loopTiming = { sim: 0, work: 0 };

/**
 * Fixed-timestep loop: the simulation runs at `stepHz` whatever the display
 * rate, and rendering happens once per animation frame. While paused no
 * step runs and no time builds up.
 */
export function startLoop(opts: LoopOptions, step: StepFn, render: RenderFn): void {
  const dt = 1 / opts.stepHz;
  let accumulator = 0;
  let last = -1;

  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    if (last < 0) last = now;
    let frameTime = (now - last) / 1000;
    last = now;
    if (frameTime > opts.maxFrameTime) frameTime = opts.maxFrameTime;

    if (!opts.paused()) accumulator += frameTime * opts.speed();
    const t1 = performance.now();
    while (accumulator >= dt) {
      step();
      accumulator -= dt;
    }
    const t2 = performance.now();
    render(accumulator / dt, frameTime);
    loopTiming.sim = t2 - t1;
    loopTiming.work = performance.now() - now;
  };

  requestAnimationFrame(frame);
}
