// Lanternfall: wires the pure sim to the renderer, camera, build tool and
// HUD, and exposes the dev hook window.__lanternfall for browser checks.

import './style.css';
import { sound } from './audio/index.ts';
import { above, inHisEyes } from './audio/ears.ts';
import { startLoop, loopTiming } from './core/loop.ts';
import { loadSettings, saveSettings } from './core/settings.ts';
import { AutoQuality } from './render/autoQuality.ts';
import { AS_DETAIL, isQuality, mixQuality, type Picks, type Quality } from './render/quality.ts';
import { createNightLights } from './render/nightLights.ts';
import { treadPaths, unpackPaths } from './render/paths.ts';
import { key, toolForKey, useBinds } from './game/binds.ts';
import { mountHints } from './ui/hints.ts';
import { mountStuckList } from './ui/stuckList.ts';
import { mountPauseMenu } from './ui/pauseMenu.ts';
import { BuildTool } from './game/buildTool.ts';
import { OverheadCamera } from './game/camera.ts';
import { Keys } from './game/keys.ts';
import { createGlow, LOOK_NAMES, LOOKS, type LookName } from './render/look.ts';
import type { AirDef } from './render/atmosphere.ts';
import { createGpuTimer } from './render/gpuTimer.ts';
import { lightHour } from './ui/openingPlan.ts';
import { createWorld, daylightAt, SPAN } from './render/scene.ts';
import { wearClan } from './render/city/clanWalls.ts';
import { createTownView } from './render/townView.ts';
import { createWeatherView } from './render/weatherView.ts';
import { terrainHeight, groundAt } from './render/city/terrain.ts';
import { skyAt, strike } from './sim/weather.ts';
import { createFireView } from './render/fireView.ts';
import { steerGeneral } from './render/motion.ts';
import { HORSE_COATS, horseBody } from './data/horseCoats.ts';
import { horseClip, RIDERS } from './data/riders.ts';
import { createCatchView } from './render/catchView.ts';
import { createCaravanView } from './render/caravanView.ts';
import { createLostChildView } from './render/lostChild.ts';
import { speak } from './sim/lordWord.ts';
import { drawParley } from './sim/parley.ts';
import { drawEvent } from './sim/townEvents.ts';
import { createFishView } from './render/fishView.ts';
import { createUnitView, feetAt, isAnimal } from './render/unitView.ts';
import { setCrest } from './render/crest.ts';
import { createAutosave } from './game/autosave.ts';
import { newTown, play } from './game/newTown.ts';
import { askToKeep, readCard, writeTown } from './core/saveStore.ts';
import { packTown, REOPEN } from './game/saves.ts';
import { downloadTown } from './ui/downloadTown.ts';
import { mountNewerTown } from './ui/newerTown.ts';
import { DAY_TICKS, GRID, TICK_HZ, TILE, VOLLEY } from './sim/config.ts';
import { engineSpot, handEngine } from './sim/engines.ts';
import { buildingAt, buildingCentre, inGrid, keepOf } from './sim/grid.ts';
import { HomeKey } from './game/homeKey.ts';
import { SlowDown } from './ui/warnWords.ts';
import { ruinAt } from './sim/repairs.ts';
import { BOT_EVERY, botCommands } from './sim/bot.ts';
import { hourOf, seasonOf } from './sim/clock.ts';
import type { Level, LordId, RaiderRole, Season, SquadType } from './sim/config.ts';
import { hashState } from './sim/hash.ts';
import { applyCommands, step } from './sim/sim.ts';
import { NO_RAIDS } from './sim/raids.ts';
import { ROOF } from './sim/stairTower.ts';
import { createState } from './sim/state.ts';
import { mayStepOut, type StepOutPlace } from './sim/stepOut.ts';
import { useValley } from './sim/land.ts';
import { updateVeil } from './render/veil.ts';
import { valleyFor } from './sim/valley.ts';
import { scoutBound } from './sim/scouts.ts';
import { frontierRegions, regionAt } from './sim/territory.ts';
import { createTerritoryView } from './render/territoryView.ts';
import { siegeFort, siegeTown, testTown, type SiegeLayout } from './sim/town.ts';
import type { LordMoment, ParleyKind, Command, GeneralInput, SimState, SquadCall, Unit, TownEventId, Weather } from './sim/types.ts';
import type { Extra } from './render/unitView.ts';
import { mountFpsMeter } from './ui/fps.ts';
import { mountHud } from './ui/hud.ts';
import { mountArmyPanel, TACTIC_KEYS } from './ui/armyPanel.ts';
import { fieldAt } from './sim/fields.ts';
import { pastureAt } from './sim/pastures.ts';
import { yardAt } from './sim/yards.ts';
import { mountHappinessPanel } from './ui/happinessPanel.ts';
import { mountBuildingPanel, type Picked } from './ui/buildingPanel.ts';
import { mountPlunderPanel } from './ui/plunderPanel.ts';
import { mountDungeonCard } from './ui/dungeonCard.ts';
import { mountTradePanel } from './ui/tradePanel.ts';
import { mountParleyCard } from './ui/parleyCard.ts';
import { mountTownCard } from './ui/townCard.ts';
import { mountEnginePanel } from './ui/enginePanel.ts';
import { createReachView } from './render/reachView.ts';
import { mountReachKey } from './ui/reachKey.ts';
import { mountStockTags } from './ui/stockTags.ts';
import { reachesOf, type Reach, type Reacher } from './sim/reach.ts';
import { isFoodHut, spotsOf } from './ui/foodSpots.ts';
import { canDo, volleyRange } from './sim/tactics.ts';
import { rangeIn } from './sim/weather.ts';
import { createSquadMarks } from './render/squadMarks.ts';
import { createCutMarks } from './render/cutMarks.ts';
import { Falling } from './render/falling.ts';
import { createFallingView } from './render/fallingView.ts';
import { createWaitingSites } from './render/waitingSites.ts';
import { createSpotView } from './render/spotView.ts';
import { OrderInput } from './game/orders.ts';
import { layLine, lineCommands, lineDots, lineSquad } from './game/lineOrder.ts';
import { raidBands } from './game/raidBands.ts';
import { FirstPerson } from './game/firstPerson.ts';
import { EYE_NEAR, EYE_NEAR_INSIDE } from './render/wallWalk.ts';
import { createViewModel } from './render/general/viewModel.ts';
import { createBlood } from './render/general/blood.ts';
import { mountGeneralHud } from './ui/generalHud.ts';
import { generalUnit } from './sim/general.ts';
import { lightSources, litMask, paidLights } from './sim/lights.ts';

const settings = loadSettings();
useBinds(settings.keys);
const params = new URLSearchParams(window.location.search);
const newSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0]! & 0x7fffffff;
/** M10: a saved town to go on with, or a new one by the choices on the new-town screen. */
const { slot, open: opened, saved } = play();
const { level: LEVEL, townEvents } = newTown();
let state: SimState = opened?.state ?? createState(Number(params.get('seed')) || newSeed(), { level: LEVEL, townEvents, noble: newTown().house, crest: newTown().crest });
if (opened) unpackPaths(state, opened.paths);
if (opened) useValley(valleyFor(state.seed)); // createState sets a new town's land; a saved one needs its own before the world is built
/** The player's own town: the dev hook can swap `state` for another, which is never saved. */
const home = state;

const canvas = document.getElementById('view') as HTMLCanvasElement;
const hudEl = document.getElementById('hud')!;
const world = createWorld(canvas);
let look: LookName = LOOK_NAMES.includes(params.get('look') as LookName) ? (params.get('look') as LookName) : settings.pixels ? 'pixel-fine' : 'lowpoly';
// 7m, 9j: whose walls the town builds and whose crest it flies, fixed before the town is drawn and never
// changed in play (owner): start.ts has asked.
wearClan(newTown().house);
setCrest(newTown().crest);
const town = createTownView(world.scene, LOOKS[look].kit, world.groundMat);
/** M6: region borders on the land (hidden in first person). */
const territory = createTerritoryView(world.scene);
/** M6: the land is built for this seed's valley; a town with another seed rebuilds it. */
let landSeed = state.seed;
const units = createUnitView(world.scene);
const fish = createFishView(world.scene); // 9d
const catches = createCatchView(world.scene); // 9n
const caravan = createCaravanView(world.scene); // 9f
const lostChild = createLostChildView(world.scene); // 9t
const rodTip = world.camera.position.clone();
const glow = createGlow(world.scene);
/** Round 5: real light from the nearest lanterns and torches, ground pools for the rest. */
const nightLights = createNightLights(world.scene, world.camera);
const fires = createFireView(world.scene, town.topAt);
const weather = createWeatherView(world.scene, window.matchMedia('(prefers-reduced-motion: reduce)').matches); // 9h
const gpu = createGpuTimer(world.renderer.getContext() as WebGL2RenderingContext);
world.setKit(LOOKS[look].kit);
/** Graphics quality (round 4): saved in the settings; `?quality=low|medium|high` overrides it for one visit. */
let quality: Quality = isQuality(params.get('quality')) ? (params.get('quality') as Quality) : settings.quality === 'auto' ? settings.autoAt : settings.quality;
/** 13: finds the level by itself; null when the player (or the address) picked one. */
let auto = settings.quality === 'auto' && !isQuality(params.get('quality')) ? new AutoQuality(quality) : null;
/** What Auto was judging: from his eyes or above, and which town. */
let autoOn = '';
/** 19: share of the dust drawn. */
let dustShare = 1;
/** 22: the settings beside Detail; a level from the address is drawn whole until the player changes one. */
let picks: Picks = isQuality(params.get('quality')) ? AS_DETAIL : settings;
setQuality(quality);
/** 13b: a change of level in play waits until its shaders are made (`readyFor`); one asked for since takes its place. */
let asked = 0;
function changeQuality(q: Quality): void {
  quality = q;
  const mine = ++asked;
  const go = (): void => {
    if (mine !== asked) return;
    setQuality(q);
    auto?.hold();
  };
  void world.readyFor(mixQuality(q, picks), () => mine === asked).then(go, go);
}
function setQuality(q: Quality): void {
  quality = q;
  const def = mixQuality(q, picks);
  world.setQuality(def);
  town.setPuffs(def.puffs);
  fires.setPuffs(def.puffs);
  weather.setShare(def.drops);
  dustShare = def.air ? Math.min(1, def.puffs / 8) : 0.45;
  nightLights.setCount(def.lights);
}
/** 22: shadows, grass and trees, or light effects changed. */
function pickParts(): void {
  picks = settings;
  changeQuality(quality);
}
/** The settings menu's pick. */
function pickQuality(q: Quality | 'auto'): void {
  settings.quality = q;
  saveSettings(settings);
  auto = q === 'auto' ? new AutoQuality(quality) : null;
  if (q !== 'auto') changeQuality(q);
}
function runAuto(dt: number): void {
  if (!auto) return;
  const on = `${fp.active}|${state.seed}|${look}`;
  if (on !== autoOn) {
    autoOn = on;
    auto.hold();
  }
  const calm = !fp.active && !state.units.some((u) => (u.kind === 'raider' || u.kind === 'ram') && u.camp < 0);
  if (!auto.frame(dt, !paused && state.outcome === 'playing', calm)) return;
  changeQuality(auto.level);
  settings.autoAt = auto.level;
  saveSettings(settings);
}
void units.setKit(LOOKS[look].kit);
/** 7d: the hour always-daylight draws, and how much the night glow shows under it. */
const DAY_HOUR = 13;
const DAY_GLOW = 0.5;
/** Render-only overrides for look screenshots: the clock shown, without stepping the sim. */
let viewHour: number | null = null;
/** Render-only season override (screenshots and look checks). */
let viewSeason: Season | null = null;
/** 9h: render-only weather override; the drawn sky when the weather switch is off. */
let viewWeather: Weather | null = null;
const CLEAR_SKY = { cloud: 0, gloom: 0, rain: 0, snow: 0, wet: 0, lying: 0 };
const lookAt = world.camera.position.clone();
let animTime = 0;
let lastPixels = 0;

let paused = opened !== null; // M10: a saved town waits for its player
let speed = 1;
const pending: Command[] = [];
const queue = (c: Command): void => {
  pending.push(c);
};

const keys: Keys = new Keys((): boolean => fp.active, (code, e) => {
  // M10: the menu has the keys to itself (this is for a press that landed outside it).
  if (menu.open) {
    if (e.code === 'Escape') menu.hide();
    return;
  }
  // 9t: an open event card takes the keys: Escape puts it aside, the rest wait.
  if (townCard.open) {
    if (code === 'Escape') townCard.hide();
    return;
  }
  if (parleyCard.open) {
    if (code === 'Escape') parleyCard.hide(); // 9s
    return;
  }
  if (dungeon.open) {
    if (code === 'Escape') dungeon.hide(); // 34
    return;
  }
  if (code === 'KeyB' && fp.active && (state.town.card || state.parley.card)) {
    leaveFirstPerson(false); // he stays yours and stands there; F goes back into his eyes
    if (state.town.card) townCard.show();
    else parleyCard.show();
    return;
  }
  // First person (M4): weapons, F out; Space still pauses.
  if (code === 'KeyF') {
    if (fp.active) leaveFirstPerson(true);
    else enterFirstPerson();
    return;
  }
  if (fp.active) {
    if (code === 'Space') paused = !paused;
    else if (code === 'Escape') menu.show(); // (the first Esc only lets the mouse go: the browser keeps it)
    else fp.onKey(code);
    return;
  }
  // 9v: with squads chosen, Shift + a letter is a tactic (or Hold), if one of them can do it.
  const tactic = e.shiftKey && orders.chosen.length ? TACTIC_KEYS[e.code] : undefined;
  if (tactic) {
    if (tactic === 'hold' || state.squads.some((q) => orders.chosen.includes(q.id) && canDo(q.type, tactic))) orderChosen(tactic);
    return;
  }
  const picked = toolForKey(code);
  if (code === 'KeyZ') tool.rotate();
  else if (picked) {
    orders.pending = null;
    tool.select(picked);
  } else if (code === 'Escape') {
    if (orders.laying) orders.cancel();
    else if (orders.pending) orders.pending = null;
    else if (selected !== null || selectedEngine !== null || reachOf !== null) unpick();
    else if (tool.laying) tool.endRoad(); // 17: the road first, then the tool
    else if (tool.tool) tool.select(null);
    else if (orders.chosen.length) orders.chosen = [];
    else if ([hud.closeStores(), happiness.hide()].includes(true)) return; // 24: what is open goes first
    else menu.show();
  }
  // 7d: M lays the chosen squads' line with a drag (the trackpad's right-drag); N looks at raiders.
  else if (code === 'KeyM' && orders.chosen.length) {
    tool.select(null);
    orders.pending = orders.pending === 'move' ? null : 'move';
  } else if (code === 'KeyN') nextBand();
  else if (code === 'Backspace') camera.glide(homeKey.press(camera.aim(), mainAt()));
  else if (code === 'Space') paused = !paused;
  else if (code === 'Equal' || code === 'NumpadAdd') setSpeed(Math.min(3, speed + 1));
  else if (code === 'Minus' || code === 'NumpadSubtract') setSpeed(Math.max(1, speed - 1));
});
const camera = new OverheadCamera(world.camera, canvas, keys, settings);
// 27: a new town is first seen from close by.
if (!opened && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const k = state.buildings.find((b) => b.kind === 'keep');
  if (k) camera.pullBack((k.x + 1.5) * TILE, (k.y + 1.5) * TILE, 24, 40, 12);
}
const tool = new BuildTool(world.scene, world.camera, canvas, () => state, queue);
tool.onChange = () => {
  world.grid.visible = tool.tool !== null;
  if (tool.tool) orders.pending = null;
};

// ---- The army (M7; 7d: several squads, box select, lines): orders.ts does the mouse ----
/** 7d: a building a soldier can't stand on (a gate he can). */
function blockedAt(x: number, z: number): boolean {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(z / TILE);
  if (!inGrid(tx, ty)) return true;
  const b = buildingAt(state, tx, ty);
  return !!b && b.kind !== 'gate';
}
/** 7c, 7p: the building or rubble whose panel is open (a click on it), or null. */
let selected: Picked = null;
let selectedEngine: number | null = null;
/** 9u: the building whose reach is drawn: the picked one, or a lamp or torch, which have no panel. */
let reachOf: number | null = null;
const reaches = createReachView(world.scene);
/** Closes whatever is picked: its panel and the ring on the ground. */
function unpick(): void {
  selected = selectedEngine = reachOf = null;
}
const marks = createSquadMarks(world.scene);
const cutMarks = createCutMarks(world.scene); // 17
const waitingSites = createWaitingSites(world.scene); // 18
// 19: what is put down, brought down and felled.
const falling = new Falling();
const fallingView = createFallingView(world.scene, groundAt, (m) => town.geometryOf(m), (k) => world.treeLook(state, k));
/** How near a collapse (m) shakes his view, a little. */
const JOLT_NEAR = 22;
const spotView = createSpotView(world.scene); // 18
const orders = new OrderInput({
  canvas,
  hud: hudEl,
  camera: world.camera,
  state: () => state,
  hover: () => tool.point,
  blocked: (x, z) => blockedAt(x, z),
  ground: (x, y) => tool.pointAt(x, y),
  queue,
  busy: () => tool.tool !== null || fp.active,
  ordering: () => keys.down('KeyM'),
  clickGround: (p) => {
    // 7c: a click on a gate opens its panel (hold it open or shut), 7p: on any building or rubble; a click elsewhere closes it.
    const tx = Math.floor(p[0] / TILE);
    const ty = Math.floor(p[1] / TILE);
    const g = inGrid(tx, ty) ? buildingAt(state, tx, ty) : null;
    const fallen = !g && inGrid(tx, ty) ? ruinAt(state, tx, ty) : null;
    const field = !g && !fallen && inGrid(tx, ty) ? fieldAt(state, ty * GRID + tx) : null; // 9b: or a field
    const yard = !g && !fallen && inGrid(tx, ty) ? yardAt(state, ty * GRID + tx) : null; // 9m: or a graveyard
    const pasture = !g && !fallen && inGrid(tx, ty) ? pastureAt(state, ty * GRID + tx) : null; // 9p: or a pasture
    selected = pasture ? { pasture: pasture.id } : field ? { field: field.id } : yard ? { yard: yard.id } : g && g.kind !== 'lamp' ? { id: g.id } : fallen ? { x: fallen.x, y: fallen.y } : null;
    reachOf = g?.id ?? null;
    if (selected) happiness.hide();
    // 7h: a click on hidden land sends a scout there, or calls him off (the sim says why it can't).
    const r = regionAt(state, tx, ty);
    if (!g && !fallen && state.territory && state.regions[r]?.revealed === false) queue({ t: 'scout', region: r, on: !scoutBound(state, r) });
    selectedEngine = g?.kind === 'enginetower' && g.work === 0 ? g.id : null; // 7n: so does an engine tower, empty or not
  },
});
camera.rightOrbits = orders.rightOrbits;
camera.leftOrbits = () => !fp.active && keys.down('AltLeft');

/** 9u: draws the reach of what is being placed or was picked, and the tags over the food on the land. */
/** Where a unit is drawn now (its eased place), or null. */
function drawnAt(id: number): readonly [number, number] | null {
  const b = units.motion.body(id);
  return b ? [b.x, b.z] : null;
}
/** 9v: the ring the chosen archers' volley falls in, and while it's being aimed, how far each squad reaches. */
function volleyReaches(): Reach[] {
  if (fp.active || tool.tool) return [];
  const at = (what: Reach['what'], x: number, z: number, r: number): Reach => ({ what, square: false, x, z, r, min: 0 });
  const archers = state.squads.filter((q) => orders.chosen.includes(q.id) && canDo(q.type, 'volley'));
  const c = orders.pending === 'volley' ? orders.cursor : null;
  if (c) return [at('volley', c[0], c[1], VOLLEY.r), ...archers.map((q) => at('shots', q.ax, q.az, volleyRange(state, q.order === 'walls')))];
  return archers.filter((q) => q.stance === 'volley').map((q) => at('volley', q.aimX, q.aimZ, VOLLEY.r));
}
function updateReaches(): void {
  const placing = fp.active ? null : tool.placing;
  const picked = fp.active || tool.tool || reachOf === null ? null : state.buildings.find((b) => b.id === reachOf) ?? null;
  const on: Reacher | null = placing?.ghost ?? picked;
  const main: Reach[] = on ? reachesOf(on, picked ? rangeIn(state) : 1) : [];
  const others = placing ? state.buildings.filter((b) => placing.others(b) && !(on && b.x === on.x && b.y === on.y)).flatMap((b) => reachesOf(b).slice(0, 1)) : [];
  // Fields, pastures and graveyards have no ghost of their own: the farms, byres or morgues they need show in full.
  const land = !!placing && !placing.ghost && others.length > 0;
  const volley = on || land ? [] : volleyReaches();
  reaches.update(land ? others : volley.length ? volley : main, land ? [] : others, state.seed);
  reachKey.update(land ? others.slice(0, 1) : volley.length ? volley.filter((r, i) => volley.findIndex((o) => o.what === r.what) === i) : main);
  const v = camera.view();
  stockTags.update(state, { camera: world.camera, dist: v.dist, x: v.tx, z: v.tz, hidden: fp.active, food: on && isFoodHut(on.kind) ? spotsOf(state, on) : null });
}

function setSpeed(n: number): void {
  speed = fp.active ? 1 : n; // first person runs at 1×
  paused = false;
}

// ---- The general (M4) ----
const fp = new FirstPerson(canvas, keys, queue);
const viewModel = createViewModel();
world.scene.add(viewModel.group);
viewModel.group.visible = false;
world.viewModel = viewModel.group;
const blood = createBlood(world.scene);
blood.on = settings.blood;
/** 7k: the dark that closes in as the general falls, and lifts again overhead. */
const dark = document.createElement('div');
dark.style.cssText = 'position:fixed;inset:0;background:#050303;opacity:0;pointer-events:none;z-index:5';
document.body.appendChild(dark);
let darkness = 0;
/** Hit-stop: seconds left of the arms' freeze after a blow lands. */
let hitStop = 0;
let lastHit = -1;
let lastHurt = -1;
/** Dev: draw his body even in first person. */
let showGen = false;

/** 30: the picked gate or the first chosen squad, if he may step out there: what F says, and about where it is. */
function stepOutPick(): { place: StepOutPlace; x: number; z: number; say: string } | null {
  const gate = selected && 'id' in selected ? state.buildings.find((b) => b.id === (selected as { id: number }).id && b.kind === 'gate') : undefined;
  if (gate && mayStepOut(state, { gate: gate.id })) return { place: { gate: gate.id }, x: (gate.x + 0.5) * TILE, z: (gate.y + 0.5) * TILE, say: 'at this gate' };
  const squad = state.squads.find((q) => q.id === orders.chosen[0]);
  if (squad && mayStepOut(state, { squad: squad.id })) return { place: { squad: squad.id }, x: squad.ax, z: squad.az, say: `at ${squad.name}` };
  return null;
}
function doorOf(): { x: number; z: number } | null {
  const k = state.buildings.find((b) => b.kind === 'keep');
  return k ? { x: (k.x + 1.5) * TILE, z: (k.y + 3.3) * TILE } : null;
}

function enterFirstPerson(): void {
  if (!FirstPerson.ready(state)) return;
  tool.select(null);
  speed = 1;
  const at = stepOutPick();
  fp.enter(state, world.camera, at?.place, at ?? doorOf());
  hudEl.classList.add('fp');
}

function leaveFirstPerson(release: boolean): void {
  fp.exit(world.camera, release);
  hudEl.classList.remove('fp');
  camera.discardInput();
  const g = generalUnit(state);
  camera.setPose({ tx: g ? g.x : world.camera.position.x, tz: g ? g.z : world.camera.position.z, dist: 30, pitch: 0.75 });
}

/** 7d: the raider bands, nearest the keep first; N again within BAND_AGAIN seconds looks at the next. */
let bandAt = -1;
let bandTime = -1e9;
const BAND_AGAIN = 8;
function nextBand(first = false): void {
  const k = state.buildings.find((b) => b.kind === 'keep');
  const bands = raidBands(state.units, k ? (k.x + 1.5) * TILE : SPAN / 2, k ? (k.y + 1.5) * TILE : SPAN / 2, state.raids);
  if (!bands.length) return;
  const now = performance.now() / 1000;
  bandAt = first || now - bandTime > BAND_AGAIN ? 0 : (bandAt + 1) % bands.length;
  bandTime = now;
  camera.focus(bands[bandAt]!.x, bands[bandAt]!.z);
}

/** 24: the main building's middle (m), still known once it has fallen. */
let keepAt: [number, number] = [SPAN / 2, SPAN / 2];
function mainAt(): [number, number] {
  const k = keepOf(state);
  if (k) keepAt = [(k.x + 1.5) * TILE, (k.y + 1.5) * TILE];
  return keepAt;
}
const homeKey = new HomeKey();
const slowDown = new SlowDown();
/** 24: the town as the last frame left it, to see the main building fall. */
let wasPlaying: SimState | null = null;
let watched: SimState | null = null;
/** 24: each frame: 1× when a band is first seen or the main building first hit, and over to it when it falls. */
function watchTown(): void {
  const spot = mainAt();
  if (watched !== state) (watched = state), homeKey.forget();
  if (slowDown.look(state) && settings.slowForRaids && speed > 1) speed = 1;
  if (state.outcome === 'lost' && wasPlaying === state) camera.glide(homeKey.go(camera.aim(), spot));
  wasPlaying = state.outcome === 'playing' ? state : null;
}

const stockTags = mountStockTags(hudEl); // first, so every panel lies over the tags
const reachKey = mountReachKey(hudEl);
let leaving = false;
/** 9j: another town may have another house, whose walls and crest are baked into every model: load the page afresh, at the title. */
async function leave(): Promise<void> {
  // Not kept: said once (`failed`), and a second press goes all the same.
  if (autosave && !(await autosave.save()) && !leaving) return void (leaving = true);
  toTitle();
}
/** The page afresh, at the title, without saving. */
function toTitle(): void {
  const q = new URLSearchParams(window.location.search);
  for (const k of ['house', 'clan', 'crest', 'seed', 'level', 'events']) q.delete(k);
  window.location.assign(`${window.location.pathname}${q.size ? `?${q}` : ''}`);
}
const hud = mountHud(hudEl, {
  pickTool: (t) => tool.select(t),
  setSpeed,
  togglePause: () => (paused = !paused),
  goTo: (x, z) => fp.active || camera.glide({ tx: x, tz: z, dist: Math.min(camera.aim().dist, 60) }),
  house: newTown,
  leave: () => void leave(),
  playOn: () => queue({ t: 'playOn' }),
  focusRaid: () => nextBand(true),
  goHome: () => fp.active || camera.glide(homeKey.go(camera.aim(), mainAt())),
  openMenu: () => menu.show(),
  openMood: () => (unpick(), happiness.toggle()), // one panel at a time in the side column
  setReserve: (n) => queue({ t: 'reserve', n }),
  raise: () => queue({ t: 'raise' }),
});
const hints = mountHints(hud.left, () => {
  settings.hints = false;
  saveSettings(settings);
});
/** 25: goes to a workplace of the stuck list and opens its panel. */
const stuck = mountStuckList(hud.left, (id) => {
  const b = state.buildings.find((o) => o.id === id);
  if (!b || fp.active) return;
  tool.select(null);
  const { x, z } = buildingCentre(b);
  camera.glide({ tx: x, tz: z, dist: Math.min(camera.aim().dist, 60) });
  selected = { id };
  reachOf = id;
  selectedEngine = null;
  happiness.hide();
});
const sideEl = document.createElement('div');
sideEl.className = 'side-panels';
hudEl.appendChild(sideEl);
const lookAtRegion = (region: number): void => {
  const r = valleyFor(state.seed).regions[region];
  if (r) camera.setPose({ tx: (r.hx + 0.5) * TILE, tz: (r.hy + 0.5) * TILE, dist: 45, pitch: 0.85 });
};
const heldPanel = mountPlunderPanel(sideEl, { buy: (region) => queue({ t: 'buyBack', region }), look: lookAtRegion }); // 29
const buildingPanel = mountBuildingPanel(sideEl, {
  setHold: (id, hold) => queue({ t: 'gate', id, hold }),
  setFirst: (id, on) => queue({ t: 'repairFirst', id, on }),
  clear: (x, y) => queue({ t: 'demolish', x, y }),
  setTax: (level) => queue({ t: 'tax', level }),
  setWorkers: (id, n, set) => queue({ t: 'staff', id, n, ...(set ? { set } : {}) }), // 25
  enlarge: (x, y) => queue({ t: 'upgrade', x, y }),
  setTakeAll: (id, on) => queue({ t: 'takeAll', id, on }),
  setCrop: (id, crop) => queue({ t: 'crop', id, crop }),
  buyGear: (item) => queue({ t: 'gear', item }),
  visit: (lord) => dungeon.visit(lord), // 34
  close: () => unpick(),
});
const trade = mountTradePanel(sideEl, {
  trade: (good, lots) => queue({ t: 'trade', good, lots }),
  order: (good, above, below) => queue({ t: 'tradeOrder', good, above, below }),
}); // 9f
const happiness = mountHappinessPanel(sideEl);
const townCard = mountTownCard(hudEl, {
  choose: (no, choice) => queue({ t: 'town', no, choice }),
  paused: () => paused,
  setPaused: (on) => (paused = on),
  look: (x, z) => fp.active || camera.setPose({ tx: x, tz: z, dist: 60, pitch: 0.95 }),
}); // 9t
const parleyCard = mountParleyCard(hudEl, {
  choose: (no, choice) => queue({ t: 'parley', no, choice }),
  paused: () => paused,
  setPaused: (on) => (paused = on),
}); // 9s
const dungeon = mountDungeonCard(hudEl, {
  ransom: (lord) => queue({ t: 'lordRansom', lord }),
  free: (lord) => queue({ t: 'lordFree', lord }),
  paused: () => paused,
  setPaused: (on) => (paused = on),
}); // 34
const engines = mountEnginePanel(
  sideEl,
  (id, n) => queue({ t: 'staff', id, n }),
  (kind, x, y) => queue({ t: 'engine', kind, x, y }),
  () => (selectedEngine = null),
  (x, y, on) => queue({ t: 'engineFire', x, y, on }),
);
/** An order for the chosen squads: hold, a shield wall and bracing at once (9v: only to men who can; pressed again, they just hold), the rest wait for a click. */
function orderChosen(order: SquadCall): void {
  tool.select(null);
  if (order !== 'hold' && order !== 'shields' && order !== 'brace') {
    orders.pending = orders.pending === order ? null : order;
    return;
  }
  orders.pending = null;
  const able = state.squads.filter((q) => orders.chosen.includes(q.id) && (order === 'hold' || canDo(q.type, order)));
  const off = order !== 'hold' && able.every((q) => q.stance === order && !q.own);
  for (const q of able) queue({ t: 'order', squad: q.id, order: off ? 'hold' : order });
}
const army = mountArmyPanel(hudEl, {
  recruit: (type, size) => queue({ t: 'recruit', barracks: -1, type, size }),
  hire: (type) => queue({ t: 'hire', type }),
  order: orderChosen,
  resize: (squad, size) => queue({ t: 'resize', squad, size }),
  disband: (squad) => queue({ t: 'disband', squad }),
  buyHorses: (n) => queue({ t: 'horses', n }),
  bard: (squad) => queue({ t: 'bard', squad }),
  steel: (squad) => queue({ t: 'steel', squad }),
  select: (squad, add) => {
    if (squad === null) orders.chosen = [];
    else if (!add) orders.chosen = orders.chosen.length === 1 && orders.chosen[0] === squad ? [] : [squad];
    else orders.chosen = orders.chosen.includes(squad) ? orders.chosen.filter((id) => id !== squad) : [...orders.chosen, squad];
    orders.pending = null;
  },
  // 24: the two clicks before it chose the squad and let it go again.
  look: (squad) => {
    const men = state.units.filter((u) => u.kind === 'soldier' && u.squad === squad && u.hp > 0);
    if (!men.length) return;
    if (!orders.chosen.includes(squad)) orders.chosen = [...orders.chosen, squad];
    camera.focus(men.reduce((a, u) => a + u.x, 0) / men.length, men.reduce((a, u) => a + u.z, 0) / men.length);
  },
});
const genHud = mountGeneralHud(hudEl, {
  take: () => enterFirstPerson(),
  ransom: () => queue({ t: 'ransom' }),
  // 9: over to the camp that holds him.
  look: () => {
    const way = state.general.captive?.way;
    if (way) return camera.setPose({ tx: way.x, tz: way.z, dist: 40, pitch: 0.85 });
    lookAtRegion(state.general.captive?.region ?? -1);
  },
});
const fps = mountFpsMeter(hudEl);
fps.setVisible(settings.showFps || params.has('perf'));
fps.setInfo(world.renderer.info);

function simStep(): void {
  units.beforeStep(state);
  if (fp.active && fp.dying < 0) {
    const c = fp.command(state);
    const gu = generalUnit(state);
    // The sim keeps his middle out of buildings and deep water; this, his body off them and off the trees and yard props as drawn.
    if (gu && c.t === 'gen') c.input = steerGeneral(units.motion.obstacles, state, gu, c.input);
    pending.push(c);
  }
  step(state, pending.splice(0));
  treadPaths(state);
}

/** Round 5: hands the woods', yards', rock piles', camps' and buildings' shapes to the unit bodies when they change. */
let obstacleKey = '';
let buildingKey = '';
let buildingState: SimState | null = null;
function syncObstacles(): void {
  const o = world.obstacles();
  const key = `${o.key}|${town.solidRev}`;
  if (key !== obstacleKey) {
    obstacleKey = key;
    units.motion.obstacles.setCircles([...o.lists, town.solids]);
  }
  units.motion.obstacles.diggings = town.diggings;
  const k = `${state.gridRev}`;
  if (k !== buildingKey || state !== buildingState) {
    buildingKey = k;
    buildingState = state;
    units.motion.obstacles.setBuildings(state);
  }
}

/** M10: null when this town has no slot (the address chose it, or the browser keeps nothing). */
const autosave = slot === null ? null : createAutosave({
  slot, name: newTown().name, opened: opened !== null, saved, town: () => (state === home ? state : null), read: readCard,
  write: async (card, text, fits) => {
    await writeTown(card, text, fits, true);
    askToKeep();
  },
  failed: () => hud.say('This town could not be saved: the browser’s storage is full or blocked.'),
  newer: (kept) => {
    menu.hide();
    paused = true;
    document.exitPointerLock?.();
    askNewer(kept);
  },
});
// 26: a hidden tab saves only what it has changed, so looking between two tabs is no newer town.
document.addEventListener('visibilitychange', () => void (document.visibilityState === 'hidden' ? autosave?.save(true) : autosave?.check()));
const toFile = (): string => downloadTown(newTown().name, packTown(home));
const askNewer = mountNewerTown(document.body, {
  openNewer: () => {
    sessionStorage.setItem(REOPEN, String(slot));
    toTitle();
  },
  keepOwn: (free) => autosave!.moveTo(free, `${newTown().name.slice(0, 17)} (copy)`),
  toFile,
  leave: toTitle,
});
if (opened) {
  if (state.general.driven) queue({ t: 'general', on: false }); // saved in his eyes: he walks home, the view is overhead
  if (state.outcome === 'playing') hud.say(`Welcome back to ${newTown().name}. The town is paused: press ${key('pause') || 'the II button'} to go on.`, '', 15);
}

/** M10: the pause menu; what a changed setting does at once. */
const menu = mountPauseMenu(document.body, {
  name: newTown().name,
  paused: () => paused,
  setPaused: (on) => (paused = on),
  save: autosave && (() => autosave.save()),
  toFile,
  leave: () => void leave(),
  settings,
  changed: (what) => {
    saveSettings(settings);
    if (what === 'music' || what === 'effects' || what === 'nature') sound.volumes(settings);
    else if (what === 'quality') pickQuality(settings.quality);
    else if (what === 'shadows' || what === 'plants' || what === 'lights') pickParts();
    else if (what === 'pixels') look = settings.pixels ? 'pixel-fine' : 'lowpoly';
    else if (what === 'blood') blood.on = settings.blood;
    else if (what === 'showFps') fps.setVisible(settings.showFps);
    else if (what === 'hints' && settings.hints) hints.again();
  },
});

let lastFrame = performance.now();
/** 13, dev: draws each frame this many times, so the graphics card runs at full speed while it is timed. */
let drawTimes = 1;
startLoop(
  { stepHz: TICK_HZ, maxFrameTime: 0.25, paused: () => paused || state.outcome !== 'playing', speed: () => speed },
  simStep,
  (alpha, frameTime) => {
    // Building while paused: commands still apply, without moving time.
    if ((paused || state.outcome !== 'playing') && pending.length) applyCommands(state, pending.splice(0));
    autosave?.frame();
    const now = performance.now();
    const dt = Math.min(0.1, frameTime);
    runAuto((now - lastFrame) / 1000);
    // The general fell (or the town did) while we were in his eyes: back overhead.
    const gu = generalUnit(state);
    // (Just called out, he's only there from the next tick on: wait for it, or F does nothing on a fast screen.)
    const coming = pending.some((c) => c.t === 'general' && c.on);
    // 7k: if he was killed, the view goes down with him first.
    const killed = fp.active && !gu && !coming && state.general.captive !== null && state.outcome === 'playing';
    if (killed) {
      const k = fp.fall(world.camera, paused ? 0 : dt);
      if (k < 0) leaveFirstPerson(false);
      else darkness = k;
    } else if (fp.active && ((!gu && !coming) || state.outcome !== 'playing')) leaveFirstPerson(false);
    watchTown();
    if (!fp.active) darkness = Math.max(0, darkness - dt / 0.7);
    if (dark.style.opacity !== String(darkness)) dark.style.opacity = String(darkness);
    let move = 0;
    if (fp.active && gu) {
      const p = units.lerpPosition(gu.id, gu.x, gu.z, paused ? 1 : alpha);
      const handled = handEngine(state, state.general);
      move = fp.updateCamera(world.camera, p[0], p[1], dt, feetAt(state, gu, p[0], p[1]), state.general.mounted, handled ? { ...engineSpot(handled), slope: handled.engine!.slope } : null);
    } else if (!fp.active) camera.update(Math.min(0.1, (now - lastFrame) / 1000));
    {
      const v = camera.view();
      if (fp.active) world.setView(world.camera.position.x, world.camera.position.z, 0, gu && gu.tw >= 0 && gu.h < ROOF ? EYE_NEAR_INSIDE : EYE_NEAR);
      else world.setView(v.tx, v.tz, v.dist);
    }
    lastFrame = now;
    units.hideGeneral = fp.active && !showGen;
    if (!paused) animTime += dt * speed;
    // 7d: always daylight draws midday's light; night still counts in the sim.
    const dayOnly = settings.alwaysDay && viewHour === null;
    // 9h: the weather; the switch hides it here, in the drawing only.
    const sky = settings.weather ? skyAt(state, viewWeather ?? state.weather) : CLEAR_SKY;
    world.setWeather(sky, weather.flash, animTime);
    world.setClock(viewHour ?? (dayOnly ? DAY_HOUR : lightHour(state.tick)), viewSeason ?? seasonOf(state.tick));
    if (state.seed !== landSeed) {
      landSeed = state.seed;
      useValley(valleyFor(state.seed));
      world.setLand();
    }
    world.setTown(state);
    updateVeil(state, dt);
    syncObstacles();
    tool.update();
    world.setGridFocus(tool.gridFocus);
    updateReaches();

    // 7d: under always daylight the fires keep the real clock: lit at night, so you can see what's lit.
    const fireLight = dayOnly ? daylightAt(hourOf(state.tick)) : world.daylight;
    falling.look(state, { dt, paused, speed, share: dustShare, tree: (k) => world.treeLook(state, k) });
    town.setLifts(falling.lifts);
    fallingView.update(falling, falling.gone.length ? town.piecesOf(new Set(falling.gone.map((f) => f.id))) : [], seasonOf(state.tick) === 'winter');
    fallingView.prepare(town.standing);
    if (fp.active) for (const j of falling.jolts) {
      const d = Math.hypot(j.x - world.camera.position.x, j.z - world.camera.position.z);
      if (d < JOLT_NEAR) fp.shake = Math.max(fp.shake, 0.22 * (1 - d / JOLT_NEAR) * Math.min(1, j.k / 2));
    }
    town.update(state, fireLight, animTime, dt, viewHour ?? lightHour(state.tick), world.daylight);
    territory.update(state);
    territory.group.visible = !fp.active;
    cutMarks.update(state, world.camera, fp.active);
    waitingSites.update(state, world.camera, fp.active);
    spotView.update(state, fp.active ? null : tool.tool, tool.placing?.ghost ?? null);
    orders.prune(state);
    marks.group.visible = !fp.active;
    marks.update(state, { selected: orders.chosen, cursor: fp.active ? null : orders.cursor, dots: fp.active ? null : orders.dots, drawn: drawnAt }, dt);
    caravan.update(state, paused ? 0 : dt * speed, units);
    lostChild.update(state, fp.active, units);
    units.update(state, paused ? 1 : alpha, fireLight, animTime, world.camera.position);
    fish.update(state, animTime, world.camera.position);
    fires.update(state, paused ? 0 : dt * speed, world.daylight, units.buckets);
    {
      const v = camera.view();
      const roofed = fp.active && !!gu && gu.tw >= 0 && gu.h < ROOF;
      weather.update(state, sky, animTime, paused ? 0 : dt, world.daylight, world.camera.position, lookAt.set(v.tx, terrainHeight(v.tx, v.tz), v.tz), fp.active ? 0 : v.dist, settings.weather, roofed);
    }
    blood.update(state, paused ? 0 : dt, gu ? { x: gu.x, z: gu.z } : null, units.fallen, animTime);
    const g = state.general;
    if (g.hitTick !== lastHit) {
      if (lastHit >= 0 || g.hitTick > 0) {
        hitStop = 0.06;
        if (fp.active) fp.shake = Math.max(fp.shake, 0.12);
      }
      lastHit = g.hitTick;
    }
    if (g.hurtTick !== lastHurt) {
      if (fp.active && (lastHurt >= 0 || g.hurtTick > 0)) fp.shake = Math.max(fp.shake, 0.25);
      lastHurt = g.hurtTick;
    }
    hitStop = Math.max(0, hitStop - dt);
    viewModel.group.visible = fp.active && fp.dying < 0 && g.engine < 0; // (9: both hands on the ballista)
    if (viewModel.group.visible) {
      viewModel.group.position.copy(world.camera.position);
      viewModel.group.quaternion.copy(world.camera.quaternion);
      viewModel.update(g, g.swing >= 0 ? g.swing + (paused || hitStop > 0 ? 0 : alpha) : 0, dt, paused ? 0 : move, hitStop > 0);
    }
    catches.update(state, paused ? 0 : dt * speed, animTime, viewModel.group.visible ? viewModel.rodTip(rodTip) : null);
    // Under always daylight the lit fires still glow a little at night, so you can see what's lit.
    const night = Math.min(1, Math.max(0, (0.6 - fireLight) / 0.35)) * (dayOnly ? DAY_GLOW : 1);
    glow.update([town.lanternPoints, world.propLights, units.torchPoints, town.campFires, town.brazierPoints, fires.lights, units.lanternPoints], night);
    nightLights.update([town.lanternPoints, world.propLights, units.torchPoints, town.campFires, town.brazierPoints, fires.lights, units.handTorch, units.lanternPoints], ['lantern', 'lantern', 'torch', 'torch', 'brazier', 'fire', 'hand', 'lantern'], night, animTime);
    {
      // M12: heard from the spot looked at, or from his own ears.
      const v = camera.view(), m = world.camera.matrixWorld.elements;
      const l = fp.active ? inHisEyes(world.camera.position.x, world.camera.position.z, m[0]!, m[2]!) : above(v.tx, v.tz, v.dist, m[0]!, m[2]!);
      sound.frame(state, l, { time: animTime, body: (id) => units.motion.body(id), fallen: units.fallen, falling: falling.cues }, sky, paused, dt);
    }
    gpu.begin();
    lastPixels = world.draw(look);
    for (let i = 1; i < drawTimes; i++) world.draw(look);
    gpu.end();
    hud.update(state, { paused, speed, tool: tool.tool, problem: tool.problem, calm: tool.calm, hover: tool.hovered });
    army.update(state, { selected: orders.chosen, pending: orders.pending });
    buildingPanel.update(state, fp.active ? null : selected);
    stuck.update(state, fp.active);
    townCard.update(state, fp.active);
    parleyCard.update(state, fp.active);
    trade.update(state, fp.active ? null : selected);
    happiness.update(state);
    heldPanel.update(state, fp.active);
    dungeon.update(state, fp.active || menu.open || townCard.open || parleyCard.open);
    engines.update(state, fp.active ? null : selectedEngine);
    genHud.update(state, { firstPerson: fp.active, locked: fp.locked, alive: !!gu, trackpad: settings.pointer === 'trackpad', yaw: fp.yaw, place: fp.active ? '' : stepOutPick()?.say ?? '' });
    {
      const v = camera.view();
      hints.update(state, { on: settings.hints && !fp.active, trackpad: settings.pointer === 'trackpad', pose: `${Math.round(v.tx / 4)} ${Math.round(v.tz / 4)} ${Math.round(v.dist / 4)} ${v.yaw.toFixed(1)}` });
    }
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
  /** Round 5: where each unit is drawn (render only): [id, kind, x, z, push x, push z, clip, rate]. */
  bodies: () =>
    state.units.flatMap((u) => {
      const b = units.motion.body(u.id);
      return b ? [[u.id, u.kind, +b.x.toFixed(2), +b.z.toFixed(2), +b.ox.toFixed(2), +b.oz.toFixed(2), b.clip, +b.rate.toFixed(2)]] : [];
    }),
  /** 13b: people drawn, those far enough off to wait, and those waiting in this frame. */
  waits: () => { const all = state.units.flatMap((u) => units.motion.body(u.id) ?? []); return [all.length, all.filter((b) => b.far).length, all.filter((b) => b.skip).length]; },
  /** Round 5: how many units overlap a tree, prop, building or each other, as drawn and at the sim's own spot (before the fix). */
  clipCheck() {
    const out: [number, number] = [0, 0];
    const count = (pick: (u: Unit, b: { x: number; z: number; sx: number; sz: number; r: number }) => [number, number]) => {
      let solid = 0;
      let worst = 0;
      const pts: [number, number, number][] = [];
      for (const u of state.units) {
        const b = units.motion.body(u.id);
        if (!b || u.kind === 'ram' || u.hp <= 0) continue;
        const [x, z] = pick(u, b);
        units.motion.obstacles.resolve(x, z, b.r * 0.8, u.kind !== 'raider', out);
        const d = Math.hypot(out[0] - x, out[1] - z);
        if (d > 0.05) solid++;
        worst = Math.max(worst, d);
        pts.push([x, z, b.r]);
      }
      let touching = 0;
      for (let i = 0; i < pts.length; i++)
        for (let j = i + 1; j < pts.length; j++) {
          const [ax, az, ar] = pts[i]!;
          const [bx, bz, br] = pts[j]!;
          if (Math.hypot(ax - bx, az - bz) < (ar + br) * 0.7) touching++;
        }
      return { inSolid: solid, worstDepth: +worst.toFixed(2), overlappingPairs: touching, units: pts.length };
    };
    return { drawn: count((_u, b) => [b.x, b.z]), sim: count((_u, b) => [b.sx, b.sz]) };
  },
  /** Round 5: while paused, move the sim and the animation clock on by `seconds` (frame strips). */
  advance(seconds: number) {
    const n = Math.round(seconds * TICK_HZ);
    for (let i = 0; i < n; i++) simStep();
    animTime += n / TICK_HZ;
    return state.tick;
  },
  /** `mix`: 8: the first men's roles, one each (sling, bow, firebow, torch, rider, axe); the rest are axes; `tactics`: gather, split and hang back; `lord`: 8c: a warlord's band ('torch', 'widow', 'hammer', 'rider'). */
  spawnRaid(cfg: { size?: number; edge?: number; rams?: number; mix?: RaiderRole[]; tactics?: boolean; siege?: number; lord?: LordId } = {}) {
    queue({ t: 'raid', siege: cfg.siege, size: cfg.size ?? 10, edge: cfg.edge, rams: cfg.rams, mix: cfg.mix, tactics: cfg.tactics, lord: cfg.lord });
  },
  cmd(c: Command) {
    queue(c);
  },
  hash: () => hashState(state),
  /** M12: what the sound is doing: the browser's leave to play, loops and their levels, the piece playing. */
  sound: () => sound.stats(),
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
  /** 7k: who lies dead: [id, kind, fall, x, z, seconds down]. */
  fallen: () => units.fallen.map((f) => [f.id, f.kind, f.fall, +f.x.toFixed(1), +f.z.toFixed(1), +(animTime - f.at).toFixed(1)]),
  /** M4: drop into the general (true) or back overhead (false). Needs a click in the page for mouse look. */
  firstPerson: (on: boolean) => (on ? enterFirstPerson() : leaveFirstPerson(true), fp.active),
  /** M4: the first-person look (radians) without the mouse, for checks and shots. */
  look: (yaw: number, pitch = 0) => ((fp.yaw = yaw), (fp.pitch = pitch)),
  /** 7m: where the camera is, for frame-by-frame checks of his walk. */
  eye: () => world.camera.position.toArray(),
  /** M4: override the general's input fields each tick (click, hold, block, mx...), or null. */
  fpInput: (i: Partial<GeneralInput> | null) => (fp.dev = i),
  /** Render-only: draw the general from outside even in first person (model checks). */
  showGeneral: (on: boolean) => (showGen = on),
  /** Round 4: graphics quality, saved like the settings menu does. */
  setQuality: (q: Quality | 'auto') => (pickQuality(q), quality),
  /** 22: the settings beside Detail (`{ shadows: 'off' }`), not saved; returns all three. */
  setParts: (p: Partial<Picks>) => (Object.assign(settings, p), pickParts(), { shadows: settings.shadows, plants: settings.plants, lights: settings.lights }),
  /** Round 5: point lights lit and ground pools drawn. */
  nightLights: () => nightLights.stats(),
  // 7i: the sim's lights: sources, the paid ones (lamp posts, wall torches), out for want of firewood, lit tiles.
  lights: () => {
    const mask = litMask(state);
    let lit = 0;
    for (const v of mask) lit += v;
    return { sources: lightSources(state).length, paid: paidLights(state), out: state.lightsOut, litTiles: lit };
  },
  propCount: () => world.propCount(),
  /** M6: live geometries and textures (leak checks across land rebuilds). */
  memory: () => ({ ...world.renderer.info.memory, heap: (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0 }),
  pause: (on: boolean) => (paused = on),
  /** M6: clears a region's bandit camp (the same command the bot mayor sends). */
  clearCamp: (region: number) => queue({ t: 'clearCamp', region }),
  /** M6: the regions: id, name, kind, claimed, revealed (6c), camp, frontier, heart tile; 6c: across the river. */
  regions: () => {
    const v = valleyFor(state.seed);
    const front = new Set(frontierRegions(state));
    return state.regions.map((r, i) => ({ id: i, name: v.regions[i]!.name, kind: v.regions[i]!.kind, across: v.regions[i]!.across, claimed: r.claimed, revealed: r.revealed, camp: r.camp, frontier: front.has(i), heart: [v.regions[i]!.hx, v.regions[i]!.hy] }));
  },
  /** 6d: places to look at, in metres: each ford's middle, and a mountain foot (walkable ground beside a core) nearest the keep. */
  landSpots: () => {
    const v = valleyFor(state.seed);
    const mid = (ts: number[]): [number, number] => {
      let x = 0, z = 0;
      for (const t of ts) { x += (t % GRID) + 0.5; z += Math.floor(t / GRID) + 0.5; }
      return [(x / ts.length) * TILE, (z / ts.length) * TILE];
    };
    const fords = v.rivers.flatMap((r) => r.fords.map(mid));
    let foot: [number, number] = [SPAN / 2, SPAN / 2];
    let best = Infinity;
    for (let t = 0; t < GRID * GRID; t++) {
      if (v.flags[t]! & 4 || !(v.flags[t]! & 16) || !state.regions[v.regionOf[t]!]?.revealed) continue;
      const x = (t % GRID) + 0.5, z = Math.floor(t / GRID) + 0.5;
      const d = (x - GRID / 2) ** 2 + (z - GRID / 2) ** 2;
      if (d < best) { best = d; foot = [x * TILE, z * TILE]; }
    }
    // The yaw that puts the camera on the far side of the foot from the nearest core (looking at the mountain).
    let face = 0;
    best = Infinity;
    for (let t = 0; t < GRID * GRID; t++) {
      if (!(v.flags[t]! & 4)) continue;
      const x = ((t % GRID) + 0.5) * TILE, z = (Math.floor(t / GRID) + 0.5) * TILE;
      const d = (x - foot[0]) ** 2 + (z - foot[1]) ** 2;
      if (d < best) { best = d; face = Math.atan2(foot[0] - x, foot[1] - z); }
    }
    return { fords, foot, face };
  },
  /** M7: the squads: id, name, type, state, order, men/want, banner and goal. */
  squads: () =>
    state.squads.map((q) => ({ id: q.id, name: q.name, type: q.type, state: q.state, order: q.order, men: state.units.filter((u) => u.kind === 'soldier' && u.squad === q.id && u.hp > 0).length, want: q.want, banner: [+q.ax.toFixed(1), +q.az.toFixed(1)], goal: [+q.gx.toFixed(1), +q.gz.toFixed(1)] })),
  /** M7: raise a squad at the first barracks with room (the panel's Raise buttons). */
  recruit: (type: SquadType = 'pike', size = 10) => queue({ t: 'recruit', barracks: -1, type, size }),
  /** M7: give a squad an order at a point (metres), as a ground click would. */
  order: (squad: number, order: SquadCall, x?: number, z?: number) => queue({ t: 'order', squad, order, x, z }),
  /** M7 dev: a full squad standing at (x, z) at once (no barracks, no kit); defaults beside the keep. */
  spawnSquad(type: SquadType = 'pike', size = 10, x?: number, z?: number, side?: 0 | 1) {
    const k = state.buildings.find((b) => b.kind === 'keep');
    const kx = k ? (k.x + 1.5) * TILE : SPAN / 2;
    const kz = k ? (k.y + 1.5) * TILE + 12 : SPAN / 2;
    queue({ t: 'squad', type, size, x: x ?? kx, z: z ?? kz, ...(side ? { side } : {}) });
  },
  /** M7: the squad the panel has chosen (render and UI only). */
  selectSquad: (id: number | null) => (orders.chosen = id === null ? [] : [id]),
  /** 7d: choose several squads at once. */
  selectSquads: (ids: number[]) => (orders.chosen = [...ids]),
  /** 7d: lay the chosen squads' line from a to b (metres) as a right-drag would; returns every man's dot. */
  lineOrder(a: [number, number], b: [number, number] | null) {
    const men = new Map<number, number>();
    for (const u of state.units) if (u.kind === 'soldier' && u.hp > 0) men.set(u.squad, (men.get(u.squad) ?? 0) + 1);
    const places = layLine(state.squads.filter((q) => orders.chosen.includes(q.id)).map((q) => lineSquad(q, men.get(q.id) ?? 0)), a, b, blockedAt);
    for (const c of lineCommands(places)) queue(c);
    return lineDots(places).map((v) => +v.toFixed(2));
  },
  /** 7d: where the overhead camera looks and how far out (eased), and whether a trackpad has shown itself. */
  cam: () => ({ ...camera.view(), trackpad: camera.seen.trackpad }),
  /** 7d: the dots shown while a line is being laid (null when none). */
  dots: () => orders.dots,
  /** 7d: every live soldier's place: squad, slot, x, z. */
  soldiers: () => state.units.filter((u) => u.kind === 'soldier' && u.hp > 0).map((u) => ({ squad: u.squad, slot: u.slot, x: +u.x.toFixed(2), z: +u.z.toFixed(2) })),
  /** 7d: the raider bands, nearest the keep first. */
  bands: () => {
    const k = state.buildings.find((b) => b.kind === 'keep');
    return raidBands(state.units, k ? (k.x + 1.5) * TILE : SPAN / 2, k ? (k.y + 1.5) * TILE : SPAN / 2, state.raids);
  },
  /** 9t: puts a town event's card up now; false if it doesn't fit the town. */
  townEvent: (id: TownEventId) => drawEvent(state, id),
  /** 9s: puts a warlord's parley up now, or has one speak up; false if it doesn't fit the town. */
  parley: (kind: ParleyKind) => drawParley(state, kind),
  lordSays: (lord: LordId, moment: LordMoment) => speak(state, lord, moment),
  newTown: (seed?: number, level: Level = LEVEL) => {
    state = createState(seed ?? newSeed(), { level, townEvents, noble: newTown().house, crest: newTown().crest });
  },
  /** M5: a town grown by the playtest bot (src/sim/bot.ts) for `days` days with raids off, to look at a working economy. */
  botTown(seed = 1, days = 8) {
    const s = createState(seed);
    s.nextRaid = NO_RAIDS;
    while (s.tick < days * DAY_TICKS) {
      step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
      treadPaths(s);
    }
    state = s;
    pending.length = 0;
    return s.tick;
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
  /** 11a: turns air effects off or on (`{ contact: false }`), to see one or its cost; null: the quality's own. */
  air: (only: Partial<AirDef> | null) => (world.airOnly = only),
  viewClock: (hour: number | null) => (viewHour = hour),
  viewSeason: (season: Season | null) => (viewSeason = season),
  /** 9h: draws this weather, whatever the sim's is (null: the sim's). */
  viewWeather: (w: Weather | null) => (viewWeather = w),
  /** 9h: holds the sim's own weather (null: by the seed again), and one lightning strike now. */
  weather: (w: Weather | null) => (state.weather = w),
  strike: (no = state.tick) => strike(state, no),
  camPose: (p: 'overhead' | 'street' | Partial<{ tx: number; tz: number; yaw: number; pitch: number; dist: number }>) =>
    camera.setPose(p === 'overhead' ? { tx: SPAN / 2, tz: SPAN / 2 + 4, yaw: 0.55, pitch: 0.92, dist: 62 } : p === 'street' ? { tx: SPAN / 2 + 1, tz: SPAN / 2 + 14, yaw: 0.35, pitch: 0.12, dist: 15 } : p),
  /** 13: swaps in a saved sim state (a `tick-times --grow` file served beside the page), for frame-time checks. */
  async openTown(url: string) {
    state = (await (await fetch(url)).json()) as SimState;
    pending.length = 0;
    return state.tick;
  },
  /** Replaces the sim with a scripted town (test town or an M2 siege layout). */
  loadTown(kind: 'test' | 'fort' | SiegeLayout = 'test', seed = 1) {
    state = kind === 'test' ? testTown(seed) : kind === 'fort' ? siegeFort(seed, 2) : siegeTown(kind, seed); // 8a: the fort of `siege-check`'s set pieces, two ballistas on it
    pending.length = 0;
  },
  /** Render-only crowd: n characters in a block around (x, z), mixed clips. */
  crowdTest(n: number, opts: { kind?: Extra['kind']; slot?: number; x?: number; z?: number; spacing?: number } = {}) {
    const kind = opts.kind ?? 'raider';
    // 7g: animals load on first use (they draw once loaded) and need more room.
    const animal = isAnimal(kind);
    if (animal) void units.wantBody(kind);
    // 7g: a lance rider (src/data/riders.ts) gets a horse of any coat under him, both in the same movement from the same start.
    const ridden = RIDERS.includes(kind);
    const side = Math.ceil(Math.sqrt(n));
    const sp = opts.spacing ?? (animal ? 3.2 : 1.6);
    const cx = opts.x ?? SPAN / 2;
    const cz = opts.z ?? SPAN / 2;
    units.extras.length = 0;
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / side);
      const c = i % side;
      if (ridden) {
        const coat = horseBody(HORSE_COATS[i % HORSE_COATS.length]!) as Extra['kind'];
        void units.wantBody(coat);
        const slot = opts.slot ?? [2, 2, 1, 6][i % 4]!, at = { x: cx + (c - side / 2) * sp, z: cz + (r - side / 2) * sp, yaw: Math.PI * (r % 2 ? 0.1 : 0.9), clip: 'idle' as const, exact: true, start: -i * 0.37 };
        units.extras.push({ kind, ...at, slot }, { kind: coat, ...at, slot: horseClip(slot) });
        continue;
      }
      units.extras.push({ kind, x: cx + (c - side / 2) * sp, z: cz + (r - side / 2) * sp, yaw: Math.PI * (r % 2 ? 0.1 : 0.9), clip: animal ? (i % 4 === 3 ? 'walk' : i % 4 === 2 ? 'idle' : 'run') : i % 4 === 3 ? 'chop' : i % 4 === 2 ? 'idle' : 'run' });
    }
    return units.extras.length;
  },
  extras: units.extras,
  crowdShadows: (on: boolean) => units.setShadows(on),
  shadowTally: world.shadowTally,
  programs: () => world.renderer.info.programs ?? [],
  /** 13: the three.js scene, to count what is drawn and why. */
  scene: world.scene,
  /** 13: each frame drawn n times over; `stats().gpuMs` / n is then the card's time at full speed (a card with little to do slows itself down). */
  drawTimes: (n: number) => (drawTimes = n),
  gpuName: () => {
    const gl = world.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  },
};
