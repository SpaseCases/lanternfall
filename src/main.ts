// Lanternfall: wires the pure sim to the renderer, camera, build tool and
// HUD, and exposes the dev hook window.__lanternfall for browser checks.

import './style.css';
import { startLoop, loopTiming } from './core/loop.ts';
import { loadSettings, saveSettings } from './core/settings.ts';
import { isQuality, type Quality } from './render/quality.ts';
import { BuildTool, TOOLS } from './game/buildTool.ts';
import { OverheadCamera } from './game/camera.ts';
import { Keys } from './game/keys.ts';
import { createGlow, LOOK_NAMES, LOOKS, type LookName } from './render/look.ts';
import { createGpuTimer } from './render/gpuTimer.ts';
import { createWorld, SPAN } from './render/scene.ts';
import { createTownView } from './render/townView.ts';
import { createUnitView } from './render/unitView.ts';
import { TICK_HZ } from './sim/config.ts';
import { hourOf, seasonOf } from './sim/clock.ts';
import type { Season } from './sim/config.ts';
import { hashState } from './sim/hash.ts';
import { applyCommands, step } from './sim/sim.ts';
import { createState } from './sim/state.ts';
import { siegeTown, testTown, type SiegeLayout } from './sim/town.ts';
import type { Command, SimState } from './sim/types.ts';
import type { Extra } from './render/unitView.ts';
import { mountFpsMeter } from './ui/fps.ts';
import { mountHud } from './ui/hud.ts';

const settings = loadSettings();
const params = new URLSearchParams(window.location.search);
const newSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0]! & 0x7fffffff;
let state: SimState = createState(Number(params.get('seed')) || newSeed());

const canvas = document.getElementById('view') as HTMLCanvasElement;
const hudEl = document.getElementById('hud')!;
const world = createWorld(canvas);
let look: LookName = LOOK_NAMES.includes(params.get('look') as LookName) ? (params.get('look') as LookName) : 'pixel-fine';
const town = createTownView(world.scene, LOOKS[look].kit);
const units = createUnitView(world.scene);
const glow = createGlow(world.scene);
const gpu = createGpuTimer(world.renderer.getContext() as WebGL2RenderingContext);
world.setKit(LOOKS[look].kit);
/** Graphics quality (round 4): saved in the settings; `?quality=low|medium|high` overrides it for one visit. */
let quality: Quality = isQuality(params.get('quality')) ? (params.get('quality') as Quality) : settings.quality;
world.setQuality(quality);
function setQuality(q: Quality): void {
  quality = q;
  world.setQuality(q);
  settings.quality = q;
  saveSettings(settings);
}
void units.setKit(LOOKS[look].kit);
/** Render-only overrides for look screenshots: the clock shown, without stepping the sim. */
let viewHour: number | null = null;
/** Render-only season override (screenshots and look checks). */
let viewSeason: Season | null = null;
let animTime = 0;
let lastPixels = 0;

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
  setQuality,
  quality: () => quality,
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
    const dt = Math.min(0.1, frameTime);
    if (!paused) animTime += dt * speed;
    world.setClock(viewHour ?? hourOf(state.tick), viewSeason ?? seasonOf(state.tick));
    world.setTown(state);
    tool.update();
    town.update(state, world.daylight);
    units.update(state, paused ? 1 : alpha, world.daylight, animTime);
    glow.update([town.lanternPoints, world.propLights, units.torchPoints], Math.min(1, Math.max(0, (0.6 - world.daylight) / 0.35)));
    gpu.begin();
    lastPixels = world.draw(look);
    gpu.end();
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
    look,
    pixelsShaded: lastPixels,
    gpuMs: +gpu.ms().toFixed(2),
    crowdTriangles: units.crowdTriangles(),
    size: [canvas.clientWidth, canvas.clientHeight],
  }),
  setSpeed,
  /** Round 4: graphics quality, saved like the settings menu does. */
  setQuality: (q: Quality) => (setQuality(q), quality),
  propCount: () => world.propCount(),
  pause: (on: boolean) => (paused = on),
  newTown: (seed?: number) => {
    state = createState(seed ?? newSeed());
  },
  // ---- M3 look spike (render-only; none of these write the sim state) ----
  looks: LOOK_NAMES,
  async setLook(name: LookName) {
    look = name;
    world.setKit(LOOKS[name].kit);
    town.setKit(LOOKS[name].kit);
    await units.setKit(LOOKS[name].kit);
    return look;
  },
  viewClock: (hour: number | null) => (viewHour = hour),
  viewSeason: (season: Season | null) => (viewSeason = season),
  camPose: (p: 'overhead' | 'street' | Partial<{ tx: number; tz: number; yaw: number; pitch: number; dist: number }>) =>
    camera.setPose(p === 'overhead' ? { tx: SPAN / 2, tz: SPAN / 2 + 4, yaw: 0.55, pitch: 0.92, dist: 62 } : p === 'street' ? { tx: SPAN / 2 + 1, tz: SPAN / 2 + 14, yaw: 0.35, pitch: 0.12, dist: 15 } : p),
  /** Replaces the sim with a scripted town (test town or an M2 siege layout). */
  loadTown(kind: 'test' | SiegeLayout = 'test', seed = 1) {
    state = kind === 'test' ? testTown(seed) : siegeTown(kind, seed);
    pending.length = 0;
  },
  /** Render-only crowd: n characters in a block around (x, z), mixed clips. */
  crowdTest(n: number, opts: { kind?: Extra['kind']; x?: number; z?: number; spacing?: number } = {}) {
    const kind = opts.kind ?? 'raider';
    const side = Math.ceil(Math.sqrt(n));
    const sp = opts.spacing ?? 1.6;
    const cx = opts.x ?? SPAN / 2;
    const cz = opts.z ?? SPAN / 2;
    units.extras.length = 0;
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / side);
      const c = i % side;
      units.extras.push({ kind, x: cx + (c - side / 2) * sp, z: cz + (r - side / 2) * sp, yaw: Math.PI * (r % 2 ? 0.1 : 0.9), clip: i % 4 === 3 ? 'chop' : i % 4 === 2 ? 'idle' : 'run' });
    }
    return units.extras.length;
  },
  extras: units.extras,
  crowdShadows: (on: boolean) => units.setShadows(on),
  gpuName: () => {
    const gl = world.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  },
};
