// Lanternfall: wires the pure sim to the renderer, camera, build tool and
// HUD, and exposes the dev hook window.__lanternfall for browser checks.

import './style.css';
import { startLoop, loopTiming } from './core/loop.ts';
import { loadSettings } from './core/settings.ts';
import { BuildTool, TOOLS } from './game/buildTool.ts';
import { OverheadCamera } from './game/camera.ts';
import { Keys } from './game/keys.ts';
import { createWorld } from './render/scene.ts';
import { createTownView } from './render/townView.ts';
import { createUnitView } from './render/unitView.ts';
import { TICK_HZ } from './sim/config.ts';
import { hourOf, seasonOf } from './sim/clock.ts';
import { hashState } from './sim/hash.ts';
import { applyCommands, step } from './sim/sim.ts';
import { createState } from './sim/state.ts';
import type { Command, SimState } from './sim/types.ts';
import { mountFpsMeter } from './ui/fps.ts';
import { mountHud } from './ui/hud.ts';

const settings = loadSettings();
const params = new URLSearchParams(window.location.search);
const newSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0]! & 0x7fffffff;
let state: SimState = createState(Number(params.get('seed')) || newSeed());

const canvas = document.getElementById('view') as HTMLCanvasElement;
const hudEl = document.getElementById('hud')!;
const world = createWorld(canvas);
const town = createTownView(world.scene);
const units = createUnitView(world.scene);

let paused = false;
let speed = 1;
const pending: Command[] = [];
const queue = (c: Command): void => {
  pending.push(c);
};

const keys = new Keys((code) => {
  const n = Number(code.replace('Digit', ''));
  if (code.startsWith('Digit') && n >= 1 && n <= TOOLS.length) tool.select(TOOLS[n - 1]!);
  else if (code === 'Escape') tool.select(null);
  else if (code === 'Space') paused = !paused;
  else if (code === 'Equal' || code === 'NumpadAdd') setSpeed(Math.min(3, speed + 1));
  else if (code === 'Minus' || code === 'NumpadSubtract') setSpeed(Math.max(1, speed - 1));
});
const camera = new OverheadCamera(world.camera, canvas, keys, settings);
const tool = new BuildTool(world.scene, world.camera, canvas, () => state, queue);
tool.onChange = () => (world.grid.visible = tool.tool !== null);

function setSpeed(n: number): void {
  speed = n;
  paused = false;
}

function focusRaid(): void {
  const r = state.units.filter((u) => u.kind !== 'villager');
  if (!r.length) return;
  let x = 0;
  let z = 0;
  for (const u of r) {
    x += u.x;
    z += u.z;
  }
  camera.focus(x / r.length, z / r.length);
}

const hud = mountHud(hudEl, {
  pickTool: (t) => tool.select(t),
  setSpeed,
  togglePause: () => (paused = !paused),
  restart: () => {
    state = createState(newSeed());
    pending.length = 0;
  },
  focusRaid,
});
const fps = mountFpsMeter(hudEl);
fps.setVisible(settings.showFps || params.has('perf'));
fps.setInfo(world.renderer.info);

function simStep(): void {
  units.beforeStep(state);
  step(state, pending.splice(0));
}

let lastFrame = performance.now();
startLoop(
  { stepHz: TICK_HZ, maxFrameTime: 0.25, paused: () => paused || state.outcome !== 'playing', speed: () => speed },
  simStep,
  (alpha, frameTime) => {
    // Building while paused: commands still apply, without moving time.
    if ((paused || state.outcome !== 'playing') && pending.length) applyCommands(state, pending.splice(0));
    const now = performance.now();
    camera.update(Math.min(0.1, (now - lastFrame) / 1000));
    lastFrame = now;
    world.setClock(hourOf(state.tick), seasonOf(state.tick));
    tool.update();
    town.update(state, world.daylight);
    units.update(state, paused ? 1 : alpha, world.daylight);
    world.renderer.render(world.scene, world.camera);
    hud.update(state, { paused, speed, tool: tool.tool });
    fps.frame(frameTime, loopTiming.sim, loopTiming.work);
  },
);

world.resize();
window.addEventListener('resize', () => world.resize());

// Dev hook for browser checks: read numbers instead of screenshots.
declare global {
  interface Window {
    __lanternfall: unknown;
  }
}
window.__lanternfall = {
  get state() {
    return state;
  },
  step(n = 1) {
    for (let i = 0; i < n; i++) simStep();
    return state.tick;
  },
  spawnRaid(cfg: { size?: number; edge?: number; rams?: number } = {}) {
    queue({ t: 'raid', size: cfg.size ?? 10, edge: cfg.edge, rams: cfg.rams });
  },
  cmd(c: Command) {
    queue(c);
  },
  hash: () => hashState(state),
  stats: () => ({
    ...fps.stats(),
    raiders: state.units.filter((u) => u.kind === 'raider').length,
    rams: state.units.filter((u) => u.kind === 'ram').length,
    villagers: state.units.filter((u) => u.kind === 'villager').length,
    buildings: state.buildings.length,
    drawCalls: world.renderer.info.render.calls,
    triangles: world.renderer.info.render.triangles,
    pixelRatio: world.renderer.getPixelRatio(),
    size: [canvas.clientWidth, canvas.clientHeight],
  }),
  setSpeed,
  pause: (on: boolean) => (paused = on),
  newTown: (seed?: number) => {
    state = createState(seed ?? newSeed());
  },
};
