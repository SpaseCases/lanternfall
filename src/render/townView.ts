// Buildings from code-built models (src/render/city/buildings.ts), low-poly or voxel: one
// InstancedMesh per model, so the whole town is a handful of draw calls. Houses pick one of
// three variants and a quarter turn from their id; walls are a post plus an arm toward every
// wall, gate or tower neighbour; a gate turns to its wall run. Damage darkens a building
// toward charred red. Lanterns and lit windows glow at night.
// Round 2: the valley has knolls and dips, so each building stands level at the highest ground
// under its footprint, on a stone footing that reaches down to the lowest (walls step with the
// land, the way real curtain walls do).
// M5: sites show as a pegged-out footing with scaffold (walls, gates and towers as pale new
// timber), farms carry a crop that grows and ripens with the season, and stone and ore
// deposits are rock clusters that shrink as they're dug.
// Buildings pass, round 2: flags, flames, working parts and lit windows move in the material's
// shader (city/townMaterial.ts) and chimneys smoke (city/buildingFx.ts). Which ones is read from
// the villagers (who is at work where, who lives where) four times a second.

import { banksGeometry, type Plot } from './city/plots.ts';
import { drapeOver } from './drape.ts';
import { cropMax, gapAt } from '../sim/fields.ts';
import { indoors, siteCamps } from '../sim/home.ts';
import { tentPlace } from './siteTents.ts';
import { siteModel, siteStage } from './city/rising.ts';
import * as THREE from 'three';
import { keepInView } from './lean.ts';
import { BUILDINGS, GRID, TILE, WEAR, type Deposit, type Season } from '../sim/config.ts';
import { hourOf, seasonOf } from '../sim/clock.ts';
import type { Building, Ruin, SimState } from '../sim/types.ts';
import { FIRE_OUT, FIRE_UP, SKIRT, stairEnd, towerLook, wallPieces, wallSpots, type RunTile, type WallSpot } from './wallRuns.ts';
import { PITCHES } from './city/trading.ts';
import { openStalls } from '../sim/market.ts';
import { BRAZIER_LIFT, modelOf, MODELS, SEAT_MODELS, type Model, type ModelName } from './city/buildings.ts';
import { bushCircles, bushesOf } from './bushes.ts';
import { hash2 } from '../sim/rng.ts';
import { PASTURE_MODELS, RICKS, type PastureModel } from './city/pens.ts';
import { cribAt } from './flockLife.ts';
import { graveModels, YARD_MODELS, type YardModel } from './city/morgue.ts';
import { gravesIn, graveSpot, pitSpot, porchTile } from '../sim/yards.ts';
import { type CropModel, cropLook, cropModels, earthOf, growingTime, patchesOf, scarecrowAt, standsOf } from './city/crops.ts';
import { createBuildingFx, hearth, type Source } from './city/buildingFx.ts';
import { type Fx, WINTER_SMOKE } from './city/moving.ts';
import { addLife, createTownMaterials, movingShadow, tickTown } from './city/townMaterial.ts';
import { addWear, WORN_MOST, wearing, wearOf } from './city/wearing.ts';
import { addCut, cutShadow, isSpan, pieceMatrix } from './city/wallCut.ts';
import { modelGeometry } from './hidden.ts';
import type { Kit } from './props.ts';
import { groundAt, terrainHeight } from './city/terrain.ts';
import type { Piece } from './fallingView.ts';
import { createHoldView } from './holdView.ts';
import { campCircles, campsOf, pileCircles, pilesOf } from './landSolids.ts';
import { maxHp } from '../sim/walls.ts';
import { laddersAt, planAt, planSlot, type StairPlan } from '../sim/stairs.ts';
import { enginePanels, ladderSpot, panelFor } from './city/stairTower.ts';
import { type DrawnStair, setWalks, type WalkLine } from './wallWalk.ts';

/** The middle of the main building (metres): walls turn their inside to it. */
export function townOf(state: SimState): [number, number] {
  const k = state.buildings.find((b) => b.kind === 'keep');
  const half = BUILDINGS.keep.size / 2;
  return k ? [(k.x + half) * TILE, (k.y + half) * TILE] : [(GRID * TILE) / 2, (GRID * TILE) / 2];
}

/** Highest and lowest ground (m) under a footprint, sampled at its corners, edges and middle. */
export function footingSpan(x0: number, z0: number, size: number): [number, number] {
  let hi = -Infinity;
  let lo = Infinity;
  for (let j = 0; j <= 2; j++) {
    for (let i = 0; i <= 2; i++) {
      const h = terrainHeight(x0 + (size * i) / 2, z0 + (size * j) / 2);
      if (h > hi) hi = h;
      if (h < lo) lo = h;
    }
  }
  return [hi, lo];
}


const NAMES = Object.keys(MODELS) as ModelName[];
/** Models placed per building (the crop and deposit rocks are drawn on their own). */
/** 9e: the pile drawn for each deposit. */
const PILE_MODEL = { stone: 'stoneRocks', ore: 'oreRocks', coal: 'coalRocks', copper: 'copperRocks', goldore: 'goldRocks' } as const satisfies Record<Deposit, ModelName>;
const OWN_LAYOUT = new Set<ModelName>([...(Object.keys(cropModels) as CropModel[]), ...YARD_MODELS, ...PASTURE_MODELS, 'scarecrow', 'berryBush', 'berryFruit', 'berryFruitMore', 'stoneRocks', 'oreRocks', 'coalRocks', 'copperRocks', 'goldRocks', 'camp', 'campRuin', 'siteTent', 'ruinStone', 'ruinTimber', 'ruinTower', 'ruinLookout', 'ruinBig', 'shell2', 'shell3', 'shell4', 'shell5', 'shellLogs']);
const UNBUILT = new THREE.Color(0xd9c79b);
/** 7p: what the years do to a building's colours. */
const WEATHERED = new THREE.Color().setRGB(0.6, 0.6, 0.58);
/** 11c: the models that break down by parts: their colour needn't say it. */
const STONEWORK = /^(wallSpan|wallPier|towerWall|stair|engineCore)/;
const CHARRED = new THREE.Color(0x3a140c);
/** 9p-b: hay in a full rick, and the meadow's colour by season. */
const RICK = 30;
const GRASS: Record<Season, readonly [number, number, number]> = { spring: [0.34, 0.5, 0.13], summer: [0.52, 0.55, 0.17], autumn: [0.6, 0.48, 0.2], winter: [0.62, 0.55, 0.36] };
/** 9b: how fast a mill's sails turn at full work (radians a second). */
const SAIL_SPEED = 0.9;
const DEFENCE = new Set(['wall', 'gate', 'tower', 'stairtower', 'enginetower']);
/** What walls are drawn up to, tile by tile (a stair tower's walls meet its face: `stairEnd`). */
const IN_RUN = new Set(['wall', 'gate', 'tower']);
/** Footing boxes: one per sloped building, and 7c round 2 one per sloped wall span. */
const FOOTINGS = 4096;
/** Neighbour offsets (grid x, grid y → world z) and the arm turn that points +x at them. */
const DIRS: [number, number, number][] = [
  [1, 0, 0],
  [0, -1, Math.PI / 2],
  [-1, 0, Math.PI],
  [0, 1, -Math.PI / 2],
];
/** 7c: the diagonal neighbours, with the arm turn that points +x at each corner. */
const DIAGS: [number, number, number][] = [
  [1, -1, Math.PI / 4],
  [-1, -1, (3 * Math.PI) / 4],
  [-1, 1, (-3 * Math.PI) / 4],
  [1, 1, -Math.PI / 4],
];

/**
 * 7c: which neighbours a wall at (x, y) draws an arm to: every straight neighbour that is a wall,
 * gate or tower, and a diagonal one when neither tile between the two is (else the two straight
 * arms already turn the corner). So a wall dragged at any angle draws closed. Returns
 * [dx, dy, turn, diagonal] per arm.
 */
export function wallLinks(at: (x: number, y: number) => unknown, x: number, y: number): [number, number, number, boolean][] {
  const out: [number, number, number, boolean][] = [];
  for (const [dx, dy, ry] of DIRS) if (at(x + dx, y + dy)) out.push([dx, dy, ry, false]);
  for (const [dx, dy, ry] of DIAGS) if (at(x + dx, y + dy) && !at(x + dx, y) && !at(x, y + dy)) out.push([dx, dy, ry, true]);
  return out;
}

export interface TownView {
  /** `time`: seconds of game time for the working parts, `dt`: seconds since the last frame (the smoke), `hour`: the hour drawn (the lit windows). */
  update(state: SimState, daylight: number, time?: number, dt?: number, hour?: number, sky?: number): void;
  setKit(kit: Kit): void;
  /** Smoke puffs per chimney (the quality setting). */
  setPuffs(n: number): void;
  /** Sources of smoke, fire and sparks, with how hard each should burn (tests read them). */
  sources: Source[];
  /** Night glow points (lanterns, lit windows), world positions, read by the glow layer. */
  lanternPoints: THREE.Vector3[];
  /** 7i: the braziers' fires tonight (world positions), drawn as their own big light kind. */
  brazierPoints: THREE.Vector3[];
  /** M6: the fires of camps still held (torch-like flicker), world positions. */
  campFires: THREE.Vector3[];
  /** The stone and ore piles and the camps as circles people walk round, flat [x, z, r, ...]; `solidRev` changes with them. */
  readonly solids: Float32Array;
  readonly solidRev: number;
  /** The piles a quarry or a mine is digging: these stop only the player's general. */
  readonly diggings: Float32Array;
  /** 7r: how high (world y) building `id`'s drawn model stands over (x, z), or -Infinity where it doesn't. */
  topAt(id: number, x: number, z: number): number;
  /** 19: how high over its place (m) each building that is being put down is drawn, by id. */
  setLifts(lifts: ReadonlyMap<number, number>): void;
  /** 19: what these buildings were drawn with last frame, also once the sim has let go of them (ask before `update`). */
  piecesOf(ids: ReadonlySet<number>): Piece[];
  geometryOf(model: ModelName): THREE.BufferGeometry;
  /** 19: the models the town is drawn with now. */
  standing(): Iterable<ModelName>;
}

interface Placed {
  model: ModelName;
  matrix: THREE.Matrix4;
  building: Building;
  /** 7m: a wall span's end cuts (city/wallCut.ts). */
  cut?: [number, number];
  /** 19: how high over its place it is drawn now. */
  lift?: number;
}

/** 7m: where the drawn wall passes each wall tile (by tile index), as last laid out: who stands up there, and torches and braziers, go by it. */
export const drawnWalls = new Map<number, WallSpot>();

const RUIN_MODELS: ModelName[] = ['ruinStone', 'ruinTimber', 'ruinTower', 'ruinLookout', 'ruinBig', 'shell2', 'shell3', 'shell4', 'shell5', 'shellLogs'];
/** 7p: which rubble a fallen wall, gate or tower leaves: a small tower's is stone where stone walls stood beside it. */
export function ruinOf(state: SimState, r: Ruin): ModelName {
  if (r.burnt) return (['shellLogs', 'shellLogs', 'shell2', 'shell3', 'shell4', 'shell5'] as const)[BUILDINGS[r.kind].size] ?? 'shell3'; // 7r
  if (r.kind === 'stairtower' || r.kind === 'enginetower') return 'ruinBig';
  if (r.kind !== 'tower') return r.grade === 1 ? 'ruinStone' : 'ruinTimber';
  const beside = (o: { kind: string; grade: number; x: number; y: number }): boolean => o.grade === 1 && (o.kind === 'wall' || o.kind === 'gate') && Math.max(Math.abs(o.x - r.x), Math.abs(o.y - r.y)) === 1;
  return state.buildings.some(beside) || state.ruins.some(beside) ? 'ruinTower' : 'ruinLookout';
}

/** Metres past a building's walls within which its people count as working at it. */
const WORK_NEAR = 3;
/** Seconds between looks at who is working and living where. */
const LOOK_EVERY = 0.25;
/** 9f: seconds between looks at the market's stalls. */
const STALLS_EVERY = 4;

/** Who is about, as the drawing needs it: buildings somebody is working at, and houses somebody lives in. */
export function townLife(state: SimState): { busy: Set<number>; lived: Set<number>; home: Map<number, boolean> } {
  /** 9a: buildings with somebody in, and whether they're up (hiding from a raid) or in bed. */
  const home = new Map<number, boolean>();
  const busy = new Set<number>();
  const lived = new Set<number>();
  let byId: Map<number, Building> | null = null;
  for (const u of state.units) {
    if (u.kind !== 'villager') continue;
    if (u.home >= 0) lived.add(u.home);
    if (indoors(u)) home.set(u.dest, u.task === 'sheltered');
    if (u.task !== 'work' || u.job < 0 || busy.has(u.job)) continue;
    byId ??= new Map(state.buildings.map((b) => [b.id, b]));
    const b = byId.get(u.job);
    if (!b) continue;
    const half = (BUILDINGS[b.kind].size * TILE) / 2;
    const reach = half + WORK_NEAR;
    if (Math.abs(u.x - b.x * TILE - half) < reach && Math.abs(u.z - b.y * TILE - half) < reach) busy.add(b.id);
  }
  return { busy, lived, home };
}

/** A model's smoke, fire or sparks where a building of it stands. */
function sourceOf(f: Fx, m: THREE.Matrix4): Source {
  const p = new THREE.Vector3(...f.p).applyMatrix4(m);
  return { k: f.k, x: p.x, y: p.y, z: p.z, size: f.size ?? 1, dark: !!f.dark, want: 1 };
}

const KEEP_RUBBLE = [['ruinStone', -2.4, -1.8], ['ruinTimber', 2.1, -2.2], ['ruinStone', 1.6, 2.3], ['ruinTimber', -2, 2]] as const;

export function createTownView(scene: THREE.Scene, startKit: Kit = 'smooth', groundMat: THREE.Material | THREE.Material[] = new THREE.MeshLambertMaterial({ color: 0x7a8647 })): TownView {
  let kit = startKit;
  const geos = new Map<ModelName, THREE.BufferGeometry>();
  const geoFor = (k: ModelName): THREE.BufferGeometry => {
    let g = geos.get(k);
    if (!g) {
      g = modelGeometry(kit === 'smooth' ? [...MODELS[k].parts, ...((MODELS[k] as Model).worn ?? [])] : MODELS[k].parts, kit);
      geos.set(k, g);
    }
    return g;
  };
  const materials = createTownMaterials();
  const spanShadow = cutShadow();
  // 7p: a part that isn't there throws no shadow.
  const wornShadow = wearing(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'Shadow');
  const wornSpanShadow = wearing(cutShadow(), 'SpanShadow');
  /** Each model's wear, per instance. */
  const wears = new Map<ModelName, THREE.InstancedBufferAttribute | null>();
  const liveShadow = movingShadow();
  const wornLiveShadow = wearing(movingShadow(), 'MovingShadow');
  // 13b: these change when a building does. A flag's or a hung sign's shadow moves with the kept ones, about five times a second by day.
  for (const m of [spanShadow, wornShadow, wornSpanShadow, liveShadow, wornLiveShadow]) m.userData.still = true;
  const depthOf = (name: ModelName, g: THREE.BufferGeometry): THREE.Material | undefined => {
    const worn = !!g.getAttribute('wr');
    if (isSpan(name)) return worn ? wornSpanShadow : spanShadow;
    if (g.getAttribute('mv')) return worn ? wornLiveShadow : liveShadow;
    return worn ? wornShadow : undefined;
  };
  const lives = new Map<ModelName, THREE.InstancedBufferAttribute | null>();
  const fx = createBuildingFx(scene);
  const meshes = new Map<ModelName, THREE.InstancedMesh>();
  const capacity = new Map<ModelName, number>();

  const makeMesh = (name: ModelName, cap: number): THREE.InstancedMesh => {
    const old = meshes.get(name);
    if (old) {
      scene.remove(old);
      old.dispose();
    }
    const geo = geoFor(name);
    lives.set(name, addLife(geo, cap));
    wears.set(name, addWear(geo, cap));
    if (isSpan(name)) addCut(geo, cap);
    const mesh = new THREE.InstancedMesh(geo, materials.of(geo), cap);
    mesh.customDepthMaterial = depthOf(name, geo);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    keepInView(mesh);
    mesh.count = 0;
    mesh.name = name; // the clip check reads which model an instance is
    mesh.setColorAt(0, new THREE.Color(0xffffff));
    scene.add(mesh);
    meshes.set(name, mesh);
    capacity.set(name, cap);
    return mesh;
  };
  const START_CAP: Partial<Record<ModelName, number>> = { wallArm: 1024, palisadeArm: 1024, wallCore: 512, palisadeCore: 512, wallPier: 128, wallPierPost: 256, wallPierSide: 256, palisadePier: 128, wallArmDiag: 256, palisadeArmDiag: 256, stoneRocks: 320, oreRocks: 320, coalRocks: 64, copperRocks: 32, goldRocks: 32 };
  for (const k of NAMES) makeMesh(k, START_CAP[k] ?? 64);

  // 9c: the ground rises to meet a building (city/plots.ts), drawn with the valley floor's own material.
  const banks = new THREE.Mesh(new THREE.BufferGeometry(), groundMat);
  banks.receiveShadow = true;
  banks.frustumCulled = false;
  scene.add(banks);
  // Stone footings under walls and towers: one unit box, scaled per building.
  const footings = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: 0x6c675d, flatShading: true }), FOOTINGS);
  footings.castShadow = true;
  footings.receiveShadow = true;
  footings.frustumCulled = false;
  footings.count = 0;
  scene.add(footings);

  const lanternGeo = new THREE.BoxGeometry(0.22, 0.28, 0.22);
  const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 1 });
  const lanterns = new THREE.InstancedMesh(lanternGeo, lanternMat, 1024);
  lanterns.frustumCulled = false;
  lanterns.count = 0;
  scene.add(lanterns);

  let placed: Placed[] = [];
  /** 19: buildings on their way down to their place: how high over it (m), by id; and whether any was drawn so last frame. */
  let lifts: ReadonlyMap<number, number> = new Map();
  let lifted = false;
  const lm4 = new THREE.Matrix4();
  /** Smoke, fire and sparks of the buildings, then of the camps, and what each follows. */
  const sources: Source[] = [];
  let townFx: { s: Source; when: 'work' | 'hearth' | undefined; b: Building }[] = [];
  let campFx: Source[] = [];
  const holds = createHoldView(scene, groundAt);
  let lifeWait = 0;
  /** The camps' fires changed. */
  let refire = false;
  let cropKey = '';
  let bushKey = '';
  let lastTime = 0;
  let depositRev = -1;
  /** 13: the rock piles make room for a new building one frame after it is drawn, to share out the work. */
  let depositsLate = 0;
  let lights: THREE.Vector3[] = [];
  /** 7i: the lamp posts' and wall torches' lights, lit only on nights the town paid for. */
  let paidLights: THREE.Vector3[] = [];
  /** 7i: the braziers' fires (paid too), a light kind of their own: big and bright. */
  let brazierLights: THREE.Vector3[] = [];
  const brazierPoints: THREE.Vector3[] = [];
  let lastRev = -1;
  let lastState: SimState | null = null;
  const lanternPoints: THREE.Vector3[] = [];
  const campFires: THREE.Vector3[] = [];
  let campKey = '';
  /** 9l: the sites with a tent beside them, and seconds to the next look. */
  const tented = new Set<number>();
  let tentWait = 0;
  let fogKey = '';
  const c = new THREE.Color();
  const v = new THREE.Vector3();

  /** Where every model instance goes, from the building list (on a grid change only). */
  let stallsNow: number[] = [];
  let stallWait = 0;
  const layout = (state: SimState): void => {
    const occ = new Map<number, string>();
    const occGrade = new Map<number, number>();
    for (const b of state.buildings) if (IN_RUN.has(b.kind)) occ.set(b.y * GRID + b.x, b.kind), occGrade.set(b.y * GRID + b.x, b.grade);
    const at = (x: number, y: number): string | undefined => (x < 0 || y < 0 || x >= GRID || y >= GRID ? undefined : occ.get(y * GRID + x));
    placed = [];
    lights = [];
    paidLights = [];
    brazierLights = [];
    townFx = [];
    const stairs: DrawnStair[] = [];
    /** What the walls run up to: stair towers and (7n) engine towers. */
    const faces: { b: Building; plan: StairPlan }[] = [];
    let y = 0;
    let nf = 0;
    const plots: Plot[] = [];
    const fm = new THREE.Matrix4();
    const put = (model: ModelName, b: Building, cx: number, cz: number, ry: number): void => {
      const m = new THREE.Matrix4().makeRotationY(ry).setPosition(cx, y, cz);
      placed.push({ model, matrix: m, building: b });
      // 7i: lamp posts and wall torches burn only on nights the town paid for them (state.lightsOut).
      const into = model === 'brazierWall' || model === 'brazierTop' ? brazierLights : model === 'lamp' || model === 'wallTorch' ? paidLights : lights;
      for (const l of MODELS[model].lights ?? []) into.push(new THREE.Vector3(l[0], l[1], l[2]).applyMatrix4(m));
      for (const f of b.work > 0 && b.kind !== 'keep' ? [] : MODELS[model].fx ?? []) townFx.push({ s: sourceOf(f, m), when: f.when, b });
    };
    for (const b of state.buildings) {
      const size = BUILDINGS[b.kind].size * TILE;
      const cx = b.x * TILE + size / 2;
      const cz = b.y * TILE + size / 2;
      // 7c: the turn the player gave it (Z on the ghost); scripted towns get their old hashed turn.
      const turn = b.turn;
      const [hi, lo] = footingSpan(b.x * TILE, b.y * TILE, size);
      y = hi;
      // A footing under every tower and gate that stands on a slope; other buildings stand on a bank of earth (9c).
      // 7c round 2: walls get theirs per span, along the run (below).
      if (b.kind === 'stairtower' || b.kind === 'enginetower') {
        // Its own foot reaches 0.6 m down; below that, stone as wide as the tower (never up through its floor).
        if (hi - lo > 0.5 && nf < FOOTINGS) {
          fm.makeScale(4.1, hi - lo - 0.1, 4.1).setPosition(cx, lo - 0.35, cz);
          footings.setMatrixAt(nf++, fm);
        }
      } else if (b.kind === 'fisher' && b.work === 0) {
        // 9d: it stands on its own posts, half over the water: no bank of earth.
      } else if (!DEFENCE.has(b.kind)) {
        if (hi - lo > 0.06 || size > TILE) plots.push({ x: cx, z: cz, size, y: hi });
      } else if (b.kind !== 'wall' && nf < FOOTINGS && (hi - lo > 0.06 || size > TILE)) {
        const w = size * 0.82;
        fm.makeScale(w, hi - lo + 0.4, w).setPosition(cx, lo - 0.35, cz);
        footings.setMatrixAt(nf++, fm);
      }
      // A site (not a wall, gate or tower: those show as pale new timber) rises in three stages (9i).
      // 7f: the main building at its level; a raise shows the old level inside its scaffold.
      if (b.kind === 'keep') {
        if (b.hp <= 0) continue; // 19: it has fallen (falling.ts), and left its rubble
        const lv = state.territory ? Math.max(0, Math.min(3, b.grade - (b.work > 0 ? 1 : 0))) : 3;
        put(SEAT_MODELS[lv]!, b, cx, cz, 0);
        if (b.work > 0) put('raiseScaffold', b, cx, cz, 0);
        continue;
      }
      if (b.work > 0 && !DEFENCE.has(b.kind)) {
        put(siteModel(b), b, cx, cz, (turn * Math.PI) / 2);
        continue;
      }
      if (b.up > 0) put(`upScaffold${BUILDINGS[b.kind].size}` as ModelName, b, cx, cz, b.kind === 'tower' ? 0 : (turn * Math.PI) / 2); // 9g: it stands and works inside its scaffold
      switch (b.kind) {
        case 'house':
          put(modelOf(b), b, cx, cz, (turn * Math.PI) / 2);
          break;
        case 'woodcutter':
        case 'forester':
        case 'builder':
        case 'quarry':
        case 'storehouse':
        case 'mine':
        case 'smelter':
        case 'smithy':
        case 'forge':
        case 'coppersmith':
        case 'mint':
        case 'weaver':
        case 'tradepost':
        case 'barracks':
        case 'stable':
        case 'scoutpost':
        case 'outpost':
        case 'farm':
        case 'windmill':
        case 'bakery':
        case 'granary':
        case 'gatherer':
        case 'hunter':
        case 'fisher':
        case 'smokehouse':
        case 'coop':
        case 'pigpen':
        case 'byre':
        case 'well':
        case 'brewery':
        case 'morgue':
          put(modelOf(b), b, cx, cz, (turn * Math.PI) / 2);
          break;
        case 'market': { // 9f: the square, and a stall on a pitch for each kind of goods
          const ry = (turn * Math.PI) / 2;
          put('market', b, cx, cz, ry);
          for (const [k, i] of stallsNow.entries()) {
            const [sx, sz, face] = PITCHES[k]!;
            put(`stall${i}` as ModelName, b, cx + sx * Math.cos(ry) + sz * Math.sin(ry), cz - sx * Math.sin(ry) + sz * Math.cos(ry), ry + face);
          }
          break;
        }
        case 'church': // 9c: the small one, or the grand one it grew into
        case 'tavern':
          put(modelOf(b), b, cx, cz, (turn * Math.PI) / 2);
          break;
        case 'gate': {
          // Turned to its wall run; 7c: a timber gate or a stone gatehouse, its doors open or shut.
          const ew = at(b.x - 1, b.y) || at(b.x + 1, b.y);
          const ns = at(b.x, b.y - 1) || at(b.x, b.y + 1);
          const ry = !ew && ns ? Math.PI / 2 : 0;
          const stone = b.grade === 1;
          put(stone ? 'gate' : 'gateTimber', b, cx, cz, ry);
          put(stone ? (b.open ? 'gateDoorsOpen' : 'gateDoorsShut') : b.open ? 'gateLeavesOpen' : 'gateLeavesShut', b, cx, cz, ry);
          break;
        }
        case 'tower': {
          // Its walls run into it (wallRuns). 7c rounds 3 and 4: a fire lookout alone, a log
          // watchtower among palisades, the square stone tower with stone beside it (towerLook).
          const look = towerLook((tx, ty) => {
            const k = at(tx, ty);
            return k ? { kind: k, grade: occGrade.get(ty * GRID + tx) ?? 0 } : undefined;
          }, b.x, b.y);
          put(b.grade ? `${look.model}Great` : look.model, b, cx, cz, look.ry); // 9g
          // 7i: a brazier on its top (the stone tower's floor, or above a timber tower's roof).
          if (b.brazier && b.work === 0) {
            const base = y;
            y = base + (BRAZIER_LIFT[look.model] ?? 6);
            put('brazierTop', b, cx, cz, 0);
            y = base;
          }
          break;
        }
        case 'stairtower': {
          // 7m: a core and eight side panels, by the plan men walk by (sim/stairs.ts).
          const plan = planAt(state, b.x, b.y, b.turn);
          const ry = (-plan.turn * Math.PI) / 2;
          put('stairCore', b, cx, cz, ry);
          const walks = plan.walks.map((j) => planSlot(j.slot, plan.turn));
          for (let k = 0; k < 8; k++) {
            const q = panelFor(k, plan.door < 0 ? -1 : planSlot(plan.door, plan.turn), walks);
            put(q.model, b, cx, cz, ry + q.ry);
          }
          stairs.push({ b, plan, base: hi });
          faces.push({ b, plan });
          break;
        }
        case 'enginetower': {
          // 7n: blank all round, a ladder where its crew climb; the engine on it is engineView's.
          put('engineCore', b, cx, cz, 0);
          for (const q of enginePanels) put(q.model, b, cx, cz, q.ry);
          for (const l of laddersAt(state, b.x, b.y).map(ladderSpot)) put('engineLadder', b, cx + l.x, cz + l.z, l.ry);
          faces.push({ b, plan: planAt(state, b.x, b.y) });
          break;
        }
        case 'wall':
          // 7c round 2: drawn as straight runs, below, with its torch or brazier (7i).
          break;
        case 'lamp':
          put('lamp', b, cx, cz, (turn * Math.PI) / 2);
          break;
      }
    }
    // 7c round 2: every wall as straight runs of spans, with posts and piers where lines meet.
    const runTiles: RunTile[] = [];
    const runOwners: Building[] = [];
    for (const b of state.buildings) {
      if (!IN_RUN.has(b.kind)) continue;
      runTiles.push({ x: b.x, y: b.y, kind: b.kind as RunTile['kind'], grade: b.grade });
      runOwners.push(b);
    }
    for (const { b, plan } of faces) {
      for (const j of plan.joins) {
        if (j.spare) continue;
        runTiles.push(stairEnd(b.x, b.y, j.slot, [j.tile % GRID, Math.floor(j.tile / GRID)]));
        runOwners.push(b);
      }
    }
    const sm = new THREE.Matrix4();
    const lines: WalkLine[] = [];
    const pieces = wallPieces(runTiles, terrainHeight, townOf(state), lines);
    setWalks(lines, stairs.filter((q) => q.b.work === 0));
    drawnWalls.clear();
    for (const [i, spot] of wallSpots(pieces, runTiles)) {
      const b = runOwners[i]!;
      drawnWalls.set(b.y * GRID + b.x, spot);
      if (!b.brazier && !b.torch) continue;
      const fire = b.brazier ? 'brazierWall' : 'wallTorch';
      // 7m: on a stone wall out on the parapet, off the walk.
      const o = b.grade === 1 ? FIRE_OUT[fire] : 0;
      y = spot.y + (b.grade === 1 ? FIRE_UP[fire] : 0);
      put(fire, b, spot.x - Math.sin(spot.ry) * o, spot.z - Math.cos(spot.ry) * o, spot.ry);
    }
    for (const w of pieces) {
      const b = runOwners[w.tile]!;
      const lo = footingSpan(w.x - 0.7, w.z - 0.7, 1.4)[1];
      placed.push({ model: w.model, matrix: pieceMatrix(w), building: b, cut: [w.cut0, w.cut1] });
      // 7m: a span's foot reaches SKIRT below its line by itself; only a steeper drop needs more under it.
      const deep = isSpan(w.model) ? SKIRT - 0.05 : 0.06;
      if (w.y - lo > deep && nf < FOOTINGS) {
        fm.makeRotationY(w.ry).multiply(sm.makeScale(Math.max(w.sx, 1.2), w.y - lo - (isSpan(w.model) ? 0.3 : 0) + 0.4, b.grade === 1 ? 1.2 : 0.6)).setPosition(w.x, lo - 0.35, w.z);
        footings.setMatrixAt(nf++, fm);
      }
    }
    const counts = new Map<ModelName, number>();
    for (const p of placed) counts.set(p.model, (counts.get(p.model) ?? 0) + 1);
    for (const k of NAMES) {
      const need = counts.get(k) ?? 0;
      if (need > capacity.get(k)!) makeMesh(k, Math.max(need, capacity.get(k)! * 2));
    }
    const idx = new Map<ModelName, number>();
    for (const p of placed) {
      const i = idx.get(p.model) ?? 0;
      idx.set(p.model, i + 1);
      const mesh = meshes.get(p.model)!;
      mesh.setMatrixAt(i, p.matrix);
      if (p.cut && isSpan(p.model)) (mesh.geometry.getAttribute('cut') as THREE.InstancedBufferAttribute).setXY(i, ...p.cut).needsUpdate = true;
    }
    for (const k of NAMES) {
      if (OWN_LAYOUT.has(k)) continue;
      const mesh = meshes.get(k)!;
      mesh.count = idx.get(k) ?? 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
    footings.count = nf;
    // 13: only for other plots: a site's next stage lays everything out again on the same ones.
    const plotKey = plots.map((p) => `${p.x},${p.z},${p.size},${p.y}`).join('|');
    if (plotKey !== banksFor) {
      banksFor = plotKey;
      // 13b: a new town's at once; else two frames later, so it isn't in the same frame as the rest of this.
      bank = () => {
        banks.geometry.dispose();
        banks.geometry = banksGeometry(plots);
        drapeOver(plots);
        bank = null;
      };
      if (state !== lastState) bank();
      else bankWait = 2;
    }
    footings.instanceMatrix.needsUpdate = true;
    const lm = new THREE.Matrix4();
    lanterns.count = Math.min(lights.length, 1024);
    for (let i = 0; i < lanterns.count; i++) lanterns.setMatrixAt(i, lm.makeTranslation(lights[i]!.x, lights[i]!.y, lights[i]!.z));
    lanterns.instanceMatrix.needsUpdate = true;
  };

  let banksFor = '';
  let bank: (() => void) | null = null;
  let bankWait = 0;
  /** 13b: frames a change has waited to be laid out: the sim's own work on it (new ways for everyone) is in the frame it came in. */
  let held = 0;

  /** 7p: the rubble of what raiders knocked down, turned by its place. */
  let ruinKey = '';
  const layoutRuins = (state: SimState): void => {
    const fallen = state.outcome === 'lost' ? state.buildings.find((b) => b.kind === 'keep' && b.hp <= 0) : undefined;
    const key = (fallen ? 'keep|' : '') + state.ruins.map((r) => `${r.kind}${r.grade}${r.burnt ? 'b' : ''}@${r.x},${r.y}`).join('|');
    if (key === ruinKey) return;
    ruinKey = key;
    const spots = new Map<ModelName, THREE.Matrix4[]>(RUIN_MODELS.map((k) => [k, []]));
    for (const r of state.ruins) {
      const size = BUILDINGS[r.kind].size * TILE;
      const [hi, lo] = footingSpan(r.x * TILE, r.y * TILE, size);
      const turn = r.burnt ? r.turn * (Math.PI / 2) : ((r.x * 7 + r.y * 13) % 16) * (Math.PI / 8);
      spots.get(ruinOf(state, r))!.push(new THREE.Matrix4().makeRotationY(turn).setPosition(r.x * TILE + size / 2, lo + (hi - lo) * 0.4, r.y * TILE + size / 2));
    }
    if (fallen) {
      const half = (BUILDINGS.keep.size * TILE) / 2;
      for (const [i, [model, dx, dz]] of KEEP_RUBBLE.entries()) {
        const x = fallen.x * TILE + half + dx, z = fallen.y * TILE + half + dz;
        spots.get(model)!.push(new THREE.Matrix4().makeRotationY(i * 1.9).setPosition(x, groundAt(x, z), z));
      }
    }
    for (const [k, list] of spots) {
      const mesh = list.length > capacity.get(k)! ? makeMesh(k, list.length * 2) : meshes.get(k)!;
      list.forEach((m, i) => (mesh.setMatrixAt(i, m), mesh.setColorAt(i, c.setRGB(1, 1, 1))));
      mesh.count = list.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };

  /** Rocks on every live stone and ore tile, smaller as they're dug (on a node change only). */
  const layoutDeposits = (state: SimState): void => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const pos = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const piles = pilesOf(state);
    const need = { stone: 0, ore: 0, coal: 0, copper: 0, goldore: 0 };
    for (const n of piles) need[n.kind]++;
    const kinds = Object.keys(PILE_MODEL) as Deposit[];
    for (const k of kinds) if (need[k] > capacity.get(PILE_MODEL[k])!) makeMesh(PILE_MODEL[k], need[k]);
    const at = { stone: 0, ore: 0, coal: 0, copper: 0, goldore: 0 };
    for (const n of piles) {
      const { x, z, k } = n;
      q.setFromAxisAngle(up, ((n.t * 2654435761) >>> 0) / 4294967296 * Math.PI * 2);
      m.compose(pos.set(x, terrainHeight(x, z), z), q, sc.set(k, k, k));
      c.setRGB(1, 1, 1);
      const mesh = meshes.get(PILE_MODEL[n.kind])!;
      mesh.setColorAt(at[n.kind], c);
      mesh.setMatrixAt(at[n.kind]++, m);
    }
    for (const k of kinds) {
      const mesh = meshes.get(PILE_MODEL[k])!;
      mesh.count = at[k];
      mesh.instanceMatrix.needsUpdate = true;
    }
    solid.piles = pileCircles(piles, false);
    diggings = new Float32Array(pileCircles(piles, true));
    settle();
  };
  /** What people walk round here, told only when it's really changed. */
  const solid = { piles: [] as number[], camps: [] as number[], bushes: [] as number[] };
  let solids = new Float32Array(0);
  let solidRev = 0;
  let diggings = new Float32Array(0);
  const settle = (): void => {
    const next = [...solid.piles, ...solid.camps, ...solid.bushes];
    if (next.length === solids.length && next.every((n, i) => Math.fround(n) === solids[i])) return;
    solids = new Float32Array(next);
    solidRev++;
  };

  /** M6: a camp (or its ruin once cleared) at each camp region's heart, set on the lowest ground under it. */
  const layoutCamps = (state: SimState): void => {
    const camp = meshes.get('camp')!;
    const ruin = meshes.get('campRuin')!;
    let nc = 0;
    let nr = 0;
    campFires.length = 0;
    campFx = [];
    const m = new THREE.Matrix4();
    const up = new THREE.Vector3(0, 1, 0);
    const normal = new THREE.Vector3();
    const pos = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);
    const tilt = new THREE.Quaternion();
    const turn = new THREE.Quaternion();
    const camps = campsOf(state);
    camps.forEach(({ x, z, turn: ry, held }) => {
      // Tilted to the ground's slope (camps can stand on 0.8 m of fall), then set down so no
      // edge floats: the lowest point of the ring under it, measured from that plane.
      const h0 = terrainHeight(x, z);
      const gx = (terrainHeight(x + 3, z) - terrainHeight(x - 3, z)) / 6;
      const gz = (terrainHeight(x, z + 3) - terrainHeight(x, z - 3)) / 6;
      let drop = 0;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        for (const rad of [1.6, 3.3]) {
          const dx = Math.cos(a) * rad;
          const dz = Math.sin(a) * rad;
          drop = Math.min(drop, terrainHeight(x + dx, z + dz) - (h0 + gx * dx + gz * dz));
        }
      }
      tilt.setFromUnitVectors(up, normal.set(-gx, 1, -gz).normalize());
      turn.setFromAxisAngle(up, ry);
      m.compose(pos.set(x, h0 + drop - 0.02, z), tilt.multiply(turn), one);
      c.setRGB(1, 1, 1);
      if (held) {
        camp.setColorAt(nc, c);
        camp.setMatrixAt(nc++, m);
        campFires.push(new THREE.Vector3(0, 0.6, 0).applyMatrix4(m));
        for (const f of MODELS.camp.fx ?? []) campFx.push(sourceOf(f, m));
      } else {
        ruin.setColorAt(nr, c);
        ruin.setMatrixAt(nr++, m);
      }
    });
    camp.count = nc;
    ruin.count = nr;
    camp.instanceMatrix.needsUpdate = true;
    ruin.instanceMatrix.needsUpdate = true;
    if (camp.instanceColor) camp.instanceColor.needsUpdate = true;
    if (ruin.instanceColor) ruin.instanceColor.needsUpdate = true;
    // 9l: the builders' tents by far sites.
    const tent = meshes.get('siteTent')!;
    const tents: number[] = [];
    let nt = 0;
    for (const id of tented) {
      const b = state.buildings.find((o) => o.id === id);
      const p = b && nt < capacity.get('siteTent')! ? tentPlace(state, b) : null;
      if (!p) continue;
      const low = Math.min(...[[0, 0], [-1.5, 0], [1.5, 0], [0, -1.5], [0, 1.5]].map(([dx, dz]) => terrainHeight(p.x + dx!, p.z + dz!)));
      const gx = (terrainHeight(p.x + 1.5, p.z) - terrainHeight(p.x - 1.5, p.z)) / 3;
      const gz = (terrainHeight(p.x, p.z + 1.5) - terrainHeight(p.x, p.z - 1.5)) / 3;
      tilt.setFromUnitVectors(up, normal.set(-gx, 1, -gz).normalize());
      m.compose(pos.set(p.x, Math.max(low, terrainHeight(p.x, p.z) - 0.06), p.z), tilt.multiply(turn.setFromAxisAngle(up, p.yaw)), one);
      tent.setColorAt(nt, c.setRGB(1, 1, 1));
      tent.setMatrixAt(nt++, m);
      for (const l of MODELS.siteTent.lights ?? []) campFires.push(new THREE.Vector3(...l).applyMatrix4(m));
      for (const f of MODELS.siteTent.fx ?? []) campFx.push(sourceOf(f, m));
      tents.push(p.x - Math.sin(p.yaw) * 0.7, p.z - Math.cos(p.yaw) * 0.7, 0.9);
    }
    tent.count = nt;
    tent.instanceMatrix.needsUpdate = true;
    if (tent.instanceColor) tent.instanceColor.needsUpdate = true;
    // 8c: the strongholds.
    const big = holds.layout(state);
    for (const fire of big.fires) {
      campFires.push(new THREE.Vector3(0, 0.6, 0).applyMatrix4(fire));
      for (const f of MODELS.camp.fx ?? []) campFx.push(sourceOf(f, fire));
    }
    solid.camps = [...campCircles(camps), ...big.circles, ...tents];
    settle();
  };

  /** 9b: the wild berry bushes in explored land, in the season's leaves, with the fruit still on them. */
  const layBushes = (state: SimState, season: string): void => {
    const list = bushesOf(state, season);
    const kinds = ['berryBush', 'berryFruit', 'berryFruitMore'] as const;
    for (const k of kinds) if (list.length > capacity.get(k)!) makeMesh(k, Math.max(list.length, capacity.get(k)! * 2));
    const n = [0, 0, 0];
    const m = new THREE.Matrix4();
    const s = new THREE.Matrix4();
    for (const b of list) {
      m.makeRotationY(b.ry).multiply(s.makeScale(b.k, b.k, b.k)).setPosition(b.x, terrainHeight(b.x, b.z), b.z);
      for (let i = 0; i <= b.fruit; i++) {
        const mesh = meshes.get(kinds[i]!)!;
        mesh.setMatrixAt(n[i]!, m);
        mesh.setColorAt(n[i]!++, c.setHex(i ? 0xffffff : b.c));
      }
    }
    for (const [i, k] of kinds.entries()) {
      const mesh = meshes.get(k)!;
      mesh.count = n[i]!;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
    solid.bushes = bushCircles(list);
    settle();
  };

  /** 9b: how far each mill's sails have turned (radians), by the building: they pick up and slow down with the miller's work. */
  const turned = new Map<number, number>();
  const turnSails = (seconds: number): void => {
    // 11: the built-up mill's too.
    for (const name of ['windmill', 'windmillGreat'] as const) {
      const a = lives.get(name);
      if (!a) continue;
      let i = 0;
      let moved = false;
      for (const p of placed) {
        if (p.model !== name) continue;
        const id = p.building.id;
        const was = turned.get(id) ?? (id * 0.7) % (Math.PI / 2);
        const now = (was + a.getX(i) * seconds * SAIL_SPEED) % (Math.PI * 2);
        turned.set(id, now);
        if (Math.abs(a.getZ(i) - now) > 1e-5) a.setZ(i, now), (moved = true);
        i++;
      }
      if (moved) a.needsUpdate = true;
    }
  };

  /** The crops as they stand now: which stage, how high, how ripe, how much is cut (crops.ts). Written only when a field looks different. */
  const layCrops = (state: SimState, fresh: boolean): void => {
    const season = seasonOf(state.tick);
    const time = growingTime(state.tick);
    const looks = state.fields.map((f) => cropLook(f.grown, f.peak, season, time, cropMax(state, f), f.w * f.h * 4, f.crop));
    const key = looks.map((l) => `${l.model}${l.h.toFixed(2)}${l.ripe.toFixed(2)}${l.cut}`).join() + state.gridRev + season;
    if (!fresh && key === cropKey) return;
    cropKey = key;
    const count: Record<CropModel, number> = { cropSprout: 0, cropGreen: 0, cropGrain: 0, cropStubble: 0, cropStook: 0, cropVeg: 0, fieldSoil: 0, fieldFence: 0 };
    let crows = 0;
    const crow = (): THREE.InstancedMesh => meshes.get('scarecrow')!;
    if (state.fields.length > capacity.get('scarecrow')!) makeMesh('scarecrow', state.fields.length * 2);
    const m = new THREE.Matrix4();
    const tiles = [...state.fields, ...state.pastures].reduce((a, f) => a + f.w * f.h, 0);
    for (const k of Object.keys(count) as CropModel[]) if (tiles * 4 > capacity.get(k)!) makeMesh(k, Math.max(tiles * 4, capacity.get(k)! * 2));
    const set = (k: CropModel, rgb: readonly [number, number, number]): void => {
      const mesh = meshes.get(k)!;
      mesh.setMatrixAt(count[k], m);
      mesh.setColorAt(count[k]++, c.setRGB(...rgb));
    };
    /** The ground's height at (x, z), and its slope over a tile: earth and fences lean with it. */
    const lie = (x: number, z: number, turned: boolean, sy = 1): void => {
      const gx = (groundAt(x + TILE / 2, z) - groundAt(x - TILE / 2, z)) / TILE;
      const gz = (groundAt(x, z + TILE / 2) - groundAt(x, z - TILE / 2)) / TILE;
      const y = (groundAt(x + TILE / 2, z) + groundAt(x - TILE / 2, z) + groundAt(x, z + TILE / 2) + groundAt(x, z - TILE / 2)) / 4;
      if (turned) m.set(0, 0, 1, x, -gz, sy, gx, y, -1, 0, 0, z, 0, 0, 0, 1);
      else m.set(1, 0, 0, x, gx, sy, gz, y, 0, 0, 1, z, 0, 0, 0, 1);
    };
    const fence = (f: { x: number; y: number; w: number; h: number }): void => {
      const [x0, z0] = [f.x * TILE, f.y * TILE];
      for (let i = 0; i < f.w; i++) if (!gapAt(i, f.w)) for (const z of [0.08, f.h * TILE - 0.08]) lie(x0 + (i + 0.5) * TILE, z0 + z, false), set('fieldFence', [1, 1, 1]);
      for (let j = 0; j < f.h; j++) if (!gapAt(j, f.h)) for (const x of [0.08, f.w * TILE - 0.08]) lie(x0 + x, z0 + (j + 0.5) * TILE, true), set('fieldFence', [1, 1, 1]);
    };
    for (const p of state.pastures) fence(p); // 9p
    for (const [n, f] of state.fields.entries()) {
      const [x0, z0] = [f.x * TILE, f.y * TILE];
      const earth = earthOf(season);
      const sc = scarecrowAt(f.w, f.h);
      if (sc) {
        const [x, z] = [x0 + sc[0], z0 + sc[1]];
        m.makeRotationY(((f.id * 2.4) % 1.2) - 0.6).setPosition(x, groundAt(x, z), z);
        crow().setMatrixAt(crows, m);
        crow().setColorAt(crows++, c.setRGB(1, 1, 1));
      }
      for (let i = 0; i < f.w; i++) {
        for (let j = 0; j < f.h; j++) lie(x0 + (i + 0.5) * TILE, z0 + (j + 0.5) * TILE, false), set('fieldSoil', earth);
      }
      fence(f);
      for (const q of standsOf(looks[n]!, f.id, patchesOf(f.w, f.h), f.crop)) {
        m.makeScale(1.5, q.h, 1).setPosition(x0 + q.x, groundAt(x0 + q.x, z0 + q.z) + 0.02, z0 + q.z);
        set(q.k, q.c);
      }
    }
    crow().count = crows;
    crow().instanceMatrix.needsUpdate = true;
    for (const k of Object.keys(count) as CropModel[]) {
      const mesh = meshes.get(k)!;
      mesh.count = count[k];
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  };

  /** 9p-b: the pastures' cribs and standing grass, longer the more hay it holds, and the ricks in front of the byres as the town's hay comes in. */
  let pastureKey = '';
  const layPastures = (state: SimState, fresh: boolean): void => {
    const season = seasonOf(state.tick), byres = state.buildings.filter((b) => b.kind === 'byre' && b.work === 0);
    const each = byres.length ? Math.round(state.hay / byres.length) : 0;
    const key = `${state.pastures.map((p) => `${p.id}:${(p.hay / (p.w * p.h)).toFixed(1)}`).join()}${byres.length},${each},${state.gridRev}${season}`;
    if (!fresh && key === pastureKey) return;
    pastureKey = key;
    const count: Record<PastureModel, number> = { hayRick: 0, pastureCrib: 0, pastureGrass: 0 };
    const need: Record<PastureModel, number> = { hayRick: byres.length * RICKS.length, pastureCrib: state.pastures.length, pastureGrass: state.pastures.reduce((a, p) => a + p.w * p.h, 0) };
    for (const k of PASTURE_MODELS) if (need[k] > capacity.get(k)!) makeMesh(k, need[k] * 2);
    const m = new THREE.Matrix4();
    const set = (k: PastureModel, r = 1, g = 1, b = 1): void => {
      const mesh = meshes.get(k)!;
      mesh.setMatrixAt(count[k], m);
      mesh.setColorAt(count[k]++, c.setRGB(r, g, b));
    };
    for (const p of state.pastures) {
      const [x0, z0] = [p.x * TILE, p.y * TILE], [cx, cz] = cribAt(p.w);
      m.makeTranslation(x0 + cx, groundAt(x0 + cx, z0 + cz) + 0.01, z0 + cz);
      set('pastureCrib');
      const tall = season === 'winter' ? 0.28 : 0.32 + Math.min(1, p.hay / (p.w * p.h * 2)) * 1.05;
      const tint = GRASS[season];
      for (let i = 0; i < p.w; i++) for (let j = 0; j < p.h; j++) {
        const n = hash2(p.id * 64 + i, j), x = x0 + (i + 0.5) * TILE, z = z0 + (j + 0.5) * TILE;
        // Trodden short round the crib.
        const near = Math.hypot(x - x0 - cx, z - z0 - cz) < 2.4 ? 0.35 : 1;
        m.makeRotationY(Math.floor(n * 4) * (Math.PI / 2)).scale(v.set(1, tall * near * (0.8 + hash2(j, p.id * 64 + i) * 0.4), 1)).setPosition(x, groundAt(x, z), z);
        const k = 0.88 + n * 0.24;
        set('pastureGrass', tint[0] * k, tint[1] * k, tint[2] * k);
      }
    }
    for (const b of byres) {
      const half = (BUILDINGS.byre.size * TILE) / 2, cx = b.x * TILE + half, cz = b.y * TILE + half, a = (b.turn * Math.PI) / 2, top = footingSpan(b.x * TILE, b.y * TILE, half * 2)[0] + 0.04;
      for (const [i, [x, z]] of RICKS.entries()) {
        const full = Math.min(1, each / RICK - i);
        if (full < 0.06) break;
        m.makeRotationY(a + i).scale(v.set(0.75 + 0.25 * full, 0.35 + 0.65 * full, 0.75 + 0.25 * full)).setPosition(cx + x * Math.cos(a) + z * Math.sin(a), top, cz - x * Math.sin(a) + z * Math.cos(a));
        set('hayRick');
      }
    }
    for (const k of PASTURE_MODELS) {
      const mesh = meshes.get(k)!;
      mesh.count = count[k];
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  };

  /** 9m: the graveyards: their low walls, piers and porch, the yew, a stone and a mound for each grave dug, and the pit, higher the more lie in it. */
  let yardKey = '';
  const layYards = (state: SimState, fresh: boolean): void => {
    const key = state.yards.map((g) => `${g.id}:${g.graves}:${g.pit}`).join() + state.gridRev;
    if (!fresh && key === yardKey) return;
    yardKey = key;
    const list = Object.fromEntries(YARD_MODELS.map((k) => [k, [] as THREE.Matrix4[]])) as Record<YardModel, THREE.Matrix4[]>;
    const turn = new THREE.Euler();
    const put = (k: YardModel, x: number, z: number, ry = 0, sy = 1, rx = 0, rz = 0): void => void list[k].push(new THREE.Matrix4().makeRotationFromEuler(turn.set(rx, ry, rz)).scale(new THREE.Vector3(1, sy, 1)).setPosition(x, groundAt(x, z), z));
    /** A tile's length of wall, leaning with the ground along it. */
    const wall = (x: number, z: number, turned: boolean): void => {
      const [ax, az] = turned ? [0, 1] : [1, 0];
      const a = groundAt(x - ax, z - az), b = groundAt(x + ax, z + az), k = (b - a) / TILE, m = new THREE.Matrix4();
      if (turned) m.set(0, 0, -1, x, k, 1, 0, (a + b) / 2, 1, 0, 0, z, 0, 0, 0, 1);
      else m.set(1, 0, 0, x, k, 1, 0, (a + b) / 2, 0, 0, 1, z, 0, 0, 0, 1);
      list.yardStone.push(m);
    };
    for (const g of state.yards) {
      const [x0, z0, x1, z1] = [g.x * TILE + 0.1, g.y * TILE + 0.1, (g.x + g.w) * TILE - 0.1, (g.y + g.h) * TILE - 0.1];
      for (let i = 0; i < g.w; i++) if (!gapAt(i, g.w)) for (const z of [z0, z1]) wall((g.x + i + 0.5) * TILE, z, false);
      for (let j = 0; j < g.h; j++) if (!gapAt(j, g.h)) for (const x of [x0, x1]) wall(x, (g.y + j + 0.5) * TILE, true);
      // A pier at each corner and on both sides of every gap; at the front gap over the free tile the porch stands instead.
      const piers = new Map<string, [number, number]>();
      const pier = (x: number, z: number): void => {
        const at: [number, number] = [Math.min(x1, Math.max(x0, x)), Math.min(z1, Math.max(z0, z))];
        piers.set(at.join(), at);
      };
      for (const x of [x0, x1]) for (const z of [z0, z1]) pier(x, z);
      for (let i = 0; i < g.w; i++) if (gapAt(i, g.w)) for (const e of [i, i + 1]) (pier((g.x + e) * TILE, z0), i > 1 && pier((g.x + e) * TILE, z1));
      for (let j = 0; j < g.h; j++) if (gapAt(j, g.h)) for (const e of [j, j + 1]) for (const x of [x0, x1]) pier(x, (g.y + e) * TILE);
      for (const [x, z] of piers.values()) put('yardPier', x, z);
      const way = porchTile(g);
      const [wx, wz] = [(g.x + (way % g.w) + 0.5) * TILE, (g.y + Math.floor(way / g.w) + 0.5) * TILE];
      put('yardFlags', wx, wz);
      put('yardPorch', wx, z1 - 0.3);
      put('yardYew', (g.x + 2.5) * TILE, (g.y + 0.5) * TILE + 0.1);
      const arms = new Set(g.arms);
      const n = Math.min(g.graves, gravesIn(g));
      for (let i = 0; i < n; i++) {
        // Drawn a little in from the wall.
        const spot = graveSpot(g, i);
        const x = Math.min(x1 - 0.57, Math.max(x0 + 0.57, spot.x));
        const z = Math.min(z1 - 1.12, Math.max(z0 + 1.08, spot.z));
        const h = (q: number): number => hash2(g.id * 131 + i, 7 + q);
        for (const k of graveModels(n - 1 - i, arms.has(i), x !== spot.x, h)) {
          const stands = k.startsWith('mark') || k.startsWith('arms');
          // Stones sink and lean a little with the years; what lies on the ground stays flat.
          put(k, x, z + 0.06, (h(4) - 0.5) * 0.1, stands ? 0.92 + h(5) * 0.18 : 1, stands && k !== 'markSlab' && k !== 'markTomb' ? (h(6) - 0.5) * 0.12 : 0, stands && k !== 'markSlab' && k !== 'markTomb' ? (h(8) - 0.5) * (k === 'markOld' ? 0.3 : 0.1) : 0);
        }
      }
      const p = pitSpot(g);
      if (g.pit) put('pitMound', p.x, p.z + 0.15, 0, 0.35 + 0.65 * Math.min(1, g.pit / 40)), put('pitArms', p.x, p.z + 0.15);
      put('yardCross', p.x, z0 + 0.5);
    }
    for (const k of YARD_MODELS) {
      const mesh = list[k].length > capacity.get(k)! ? makeMesh(k, list[k].length * 2) : meshes.get(k)!;
      list[k].forEach((m, i) => (mesh.setMatrixAt(i, m), mesh.setColorAt(i, c.setRGB(1, 1, 1))));
      mesh.count = list[k].length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };

  /** Who works and lives where, onto the moving parts, the windows and the chimneys. */
  const layLife = (state: SimState, ease: number): void => {
    const { busy, lived, home: folkIn } = townLife(state);
    const idx = new Map<ModelName, number>();
    const dirty = new Set<ModelName>();
    for (const p of placed) {
      const i = idx.get(p.model) ?? 0;
      idx.set(p.model, i + 1);
      const a = lives.get(p.model);
      if (!a) continue;
      const b = p.building;
      const goal = busy.has(b.id) ? 1 : 0;
      const now = a.getX(i);
      const x = Math.abs(goal - now) <= ease ? goal : now + Math.sign(goal - now) * ease;
      const home = b.work > 0 && b.kind !== 'keep' ? 0 : b.kind === 'house' ? (folkIn.has(b.id) ? (folkIn.get(b.id) ? 2 : 1) : 0) : b.kind === 'forester' ? (b.workers.length ? 1 : 0) : 1;
      if (x === now && home === a.getY(i)) continue;
      a.setXY(i, x, home);
      dirty.add(p.model);
    }
    for (const k of dirty) lives.get(k)!.needsUpdate = true;
    const hour = hourOf(state.tick);
    const winter = seasonOf(state.tick) === 'winter';
    for (const { s, when, b } of townFx) {
      if (when === 'work') s.want = busy.has(b.id) ? 1 : 0;
      else if (when !== 'hearth' || b.kind === 'keep') s.want = 1;
      else if (b.kind === 'house' ? !lived.has(b.id) || (winter && b.fuel <= 0 && state.wood <= 0) : b.kind === 'forester' && !b.workers.length) s.want = 0;
      else s.want = hearth(hour, winter, ((b.id * 2654435761) >>> 0) / 4294967296);
      if (winter && s.k === 'smoke') s.want *= WINTER_SMOKE;
    }
  };

  const inv = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const topAt = (id: number, x: number, z: number): number => {
    let top = -Infinity;
    for (const p of placed) {
      if (p.building.id !== id) continue;
      const g = meshes.get(p.model)!.geometry;
      const pos = g.getAttribute('position');
      const ix = g.getIndex();
      // Buildings only turn about the vertical, so a column stays a column in the model's own space.
      at.set(x, 0, z).applyMatrix4(inv.copy(p.matrix).invert());
      const [px, pz] = [at.x, at.z];
      const n = ix ? ix.count : pos.count;
      for (let i = 0; i < n; i += 3) {
        const [a, b, d] = ix ? [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)] : [i, i + 1, i + 2];
        const [ax, az, bx, bz, dx, dz] = [pos.getX(a), pos.getZ(a), pos.getX(b), pos.getZ(b), pos.getX(d), pos.getZ(d)];
        const area = (bx - ax) * (dz - az) - (dx - ax) * (bz - az);
        if (Math.abs(area) < 1e-9) continue;
        const u = ((bx - px) * (dz - pz) - (dx - px) * (bz - pz)) / area;
        const w = ((dx - px) * (az - pz) - (ax - px) * (dz - pz)) / area;
        if (u < 0 || w < 0 || u + w > 1) continue;
        at.set(px, u * pos.getY(a) + w * pos.getY(b) + (1 - u - w) * pos.getY(d), pz).applyMatrix4(p.matrix);
        top = Math.max(top, at.y);
      }
    }
    return top;
  };

  return {
    topAt,
    lanternPoints,
    brazierPoints,
    sources,
    setPuffs: (n) => fx.setPuffs(n),
    setLifts: (l) => void (lifts = l),
    geometryOf: geoFor,
    standing: () => new Set(placed.map((p) => p.model)),
    piecesOf(ids) {
      const out: Piece[] = [], idx = new Map<ModelName, number>();
      for (const p of placed) {
        const i = idx.get(p.model) ?? 0;
        idx.set(p.model, i + 1);
        if (!ids.has(p.building.id)) continue;
        const colour = new THREE.Color();
        meshes.get(p.model)!.getColorAt(i, colour);
        out.push({ id: p.building.id, model: p.model, matrix: p.matrix, colour, wear: wears.get(p.model)?.getX(i) ?? 0, cut: p.cut });
      }
      return out;
    },
    campFires,
    get solids() {
      return solids;
    },
    get diggings() {
      return diggings;
    },
    get solidRev() {
      return solidRev;
    },
    setKit(next) {
      if (next === kit) return;
      kit = next;
      for (const g of geos.values()) g.dispose();
      geos.clear();
      for (const k of NAMES) {
        const g = geoFor(k);
        lives.set(k, addLife(g, capacity.get(k)!));
        wears.set(k, addWear(g, capacity.get(k)!));
        meshes.get(k)!.customDepthMaterial = depthOf(k, g);
        // The walls stand as they were laid, so they keep their cuts.
        if (isSpan(k)) g.setAttribute('cut', meshes.get(k)!.geometry.getAttribute('cut'));
        meshes.get(k)!.geometry = g;
        meshes.get(k)!.material = materials.of(g);
      }
    },
    update(state, daylight, time = 0, dt = 0, hour = hourOf(state.tick), sky = daylight) {
      // M5: a site finishing changes the model, not the grid, so the key counts finished buildings too.
      let finished = 0;
      for (const b of state.buildings) if (b.work === 0) finished++;
      // 7c: an upgrade to stone changes the model too (it also turns the wall back into a site).
      let stone = 0;
      for (const b of state.buildings) stone += b.grade * 2 + (b.up > 0 ? 1 : 0) + (b.work > 0 ? siteStage(b) : 0); // 9g: and a scaffold round one being built up; 9i: and a site's next stage
      // 9f: which stalls stand on the market; looked at now and then, as goods come and go.
      stallWait -= dt;
      if (state !== lastState || stallWait <= 0) {
        stallWait = STALLS_EVERY;
        const now = openStalls(state);
        if (now.join() !== stallsNow.join()) (stallsNow = now), (lastRev = -1);
      }
      let rev = ((state.gridRev * 4096 + finished) * 8192 + stone) * 64 + (state.lightRev % 64) + (state.outcome === 'lost' ? 0.5 : 0);
      if (state === lastState && lastRev !== -1 && rev !== lastRev && held < 2) {
        held++;
        rev = lastRev;
      } else held = 0;
      if (bank && --bankWait <= 0) bank();
      if (state !== lastState || rev !== lastRev) layout(state);
      const fog = state.regions.map((r) => (r.revealed ? 1 : 0)).join('');
      if (state !== lastState || state.nodeRev !== depositRev || fog !== fogKey || depositsLate === 1) {
        layoutDeposits(state);
        depositsLate = 0;
      } else if (depositsLate > 1) depositsLate--;
      else if (rev !== lastRev) depositsLate = 5; // (Frames: the next one has the paths to work out.)
      fogKey = fog;
      layoutRuins(state);
      // 9l: a tent goes up when somebody is to camp at a site, and stays till it's built.
      tentWait -= dt;
      if (state !== lastState || rev !== lastRev || tentWait <= 0) {
        tentWait = LOOK_EVERY;
        if (state !== lastState) tented.clear();
        for (const id of siteCamps(state)) tented.add(id);
        for (const id of tented) if (!state.buildings.some((b) => b.id === id && b.work > 0)) tented.delete(id);
      }
      const ck = `${state.seed}|${state.regions.map((r) => r.camp[0]).join('')}|${fog}|${[...tented].join()}|${tented.size ? `${state.gridRev},${state.nodeRev}` : ''}`;
      if (state !== lastState || ck !== campKey) {
        campKey = ck;
        refire = true;
        layoutCamps(state);
      }
      const fresh = state !== lastState || rev !== lastRev;
      lifeWait -= dt;
      if (fresh || refire || lifeWait <= 0) {
        lifeWait = LOOK_EVERY;
        layLife(state, fresh ? 1 : 0.34);
        layCrops(state, fresh);
        layYards(state, fresh); // 9m
        layPastures(state, fresh); // 9p-b
        if (fresh || refire) {
          sources.length = 0;
          for (const f of townFx) sources.push(f.s);
          sources.push(...campFx);
          fx.setSources(sources.slice());
        }
      }
      refire = false;
      const season = seasonOf(state.tick);
      const bk = `${state.seed}|${state.bushRev}|${season}|${fog}`;
      if (state !== lastState || bk !== bushKey) {
        bushKey = bk;
        layBushes(state, season);
      }
      turnSails(Math.min(0.25, Math.max(0, time - lastTime)));
      lastTime = time;
      fx.update(dt, sky);
      tickTown(time, daylight, hour);
      lastState = state;
      lastRev = rev;
      depositRev = state.nodeRev;
      const idx = new Map<ModelName, number>();
      const lifting = lifted || lifts.size > 0;
      lifted = lifts.size > 0;
      for (const p of placed) {
        const i = idx.get(p.model) ?? 0;
        idx.set(p.model, i + 1);
        if (lifting) {
          const up = lifts.get(p.building.id) ?? 0, mesh = meshes.get(p.model)!;
          if (up !== (p.lift ?? 0)) {
            p.lift = up;
            lm4.copy(p.matrix).elements[13]! += up;
            mesh.setMatrixAt(i, lm4);
            mesh.instanceMatrix.needsUpdate = true;
          }
        }
        const hpFrac = p.building.hp / maxHp(p.building);
        c.setRGB(1, 1, 1);
        if (p.building.work > 0) c.lerp(UNBUILT, 0.75);
        // 7p: greyer as it wears; scorched only below what the years alone do (half): that's raiders' work.
        const wear = wearOf(p.building);
        c.lerp(WEATHERED, Math.min(1, wear / WORN_MOST) * 0.8);
        const w = wears.get(p.model);
        if (w && Math.abs(w.getX(i) - wear) > 1e-4) w.setX(i, wear).needsUpdate = true;
        // 11c: stone shows what raiders did in its shape (city/breaking.ts), so it only darkens a little.
        const scorch = Math.max(0, Math.min(1, (WEAR.floor - hpFrac) * (STONEWORK.test(p.model) ? 0.35 : 1.8), p.building.fire * 0.9));
        c.lerp(CHARRED, scorch);
        // 13: only colours that changed are sent.
        const ic = meshes.get(p.model)!.instanceColor!, a = ic.array, o = i * 3;
        const r = Math.fround(c.r), g = Math.fround(c.g), bl = Math.fround(c.b);
        if (a[o] !== r || a[o + 1] !== g || a[o + 2] !== bl) {
          a[o] = r;
          a[o + 1] = g;
          a[o + 2] = bl;
          ic.needsUpdate = true;
        }
      }
      // Lights show from dusk; the glow layer reads the points.
      const on = daylight < 0.7;
      lanterns.visible = on;
      lanternMat.opacity = Math.min(1, (0.7 - daylight) / 0.4);
      lanternPoints.length = 0;
      if (on) for (const l of lights) lanternPoints.push(v.copy(l).clone());
      if (on && !state.lightsOut) for (const l of paidLights) lanternPoints.push(v.copy(l).clone());
      brazierPoints.length = 0;
      if (on && !state.lightsOut) for (const l of brazierLights) brazierPoints.push(l.clone());
    },
  };
}
