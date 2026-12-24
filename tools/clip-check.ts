// Buildings pass: the clipping check over every building and yard prop, alone and in every
// pairing the game draws together, then over whole towns (props, lamps and walls where they
// really stand). No browser.
//
//   node tools/clip-check.ts [ids...] [--quiet] [--town] [--seeds=1,2,3] [--part=1/3] [--clan=merchant]
//
// Exits 1 when anything clips. src/dev/clipChecks.ts says what counts.

import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { clipProblems, describe, doorRoom, flicker, gap, line, MIN_CM2, SINK, smokeProblems, solidOf, solidsOf, type Problem, type Solid } from '../src/dev/clipChecks.ts';
import { BRAZIER_LIFT, HOMES, MODELS, type ModelName } from '../src/render/city/buildings.ts';
import { type CropModel, cropModels, patchesOf } from '../src/render/city/crops.ts';
import { createTownProps, MODELS as YARD } from '../src/render/city/townProps.ts';
import { at } from '../src/render/city/kit.ts';
import type { Part } from '../src/render/props.ts';
import { createTownView } from '../src/render/townView.ts';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { BUILDINGS, DAY_TICKS, UPGRADES, type BuildingKind, type EngineKind } from '../src/sim/config.ts';
import { engineSolids, type EngineLook } from '../src/render/engineModels.ts';
import { treePos } from '../src/sim/nodes.ts';
import { roadMask } from '../src/sim/roads.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import { outOf, ROOF, SLOTS } from '../src/sim/stairTower.ts';
import { testTown } from '../src/sim/town.ts';
import type { SimState } from '../src/sim/types.ts';
import { valleyFor } from '../src/sim/valley.ts';
import { wallTown } from './wall-preview.ts';
import { PITCHES } from '../src/render/city/trading.ts';
import { isClan, wearClan } from '../src/render/city/clanWalls.ts';
import { engineTowerParts, stairTowerParts } from '../src/render/city/stairTower.ts';
import { isSpan, slid } from '../src/render/city/wallCut.ts';
import { FIRE_OUT, FIRE_UP, pierDress } from '../src/render/wallRuns.ts';

const lift = (parts: Part[], y: number): Part[] => parts.map((p) => ({ ...p, y: p.y + y }));
const of = (k: ModelName): Part[] => MODELS[k].parts;

/** Drawn only in runs, and judged there. */
const IN_RUNS = /^(wallSpan|palisadeSpan|wallArm|palisadeArm|wallPierPost|wallPierSide|stair|engineCore|engineLadder)/;

/** Everything drawn as one: each model alone, and each set the town view stacks on one spot. */
export function sets(): Record<string, Part[]> {
  const out: Record<string, Part[]> = {};
  for (const k of Object.keys(MODELS) as ModelName[]) if (!IN_RUNS.test(k)) out[k] = of(k);
  for (const [k, f] of Object.entries(YARD)) out[`prop:${k}`] = f();
  for (const k of ['gateDoorsOpen', 'gateDoorsShut'] as const) out[`gate+${k}`] = [...of('gate'), ...of(k)];
  for (const k of ['gateLeavesOpen', 'gateLeavesShut'] as const) out[`gateTimber+${k}`] = [...of('gateTimber'), ...of(k)];
  // 11e: the market with every stall on its pitch.
  out['market+stalls'] = [...of('market'), ...PITCHES.flatMap(([x, z, face], i) => at(of(`stall${i}` as ModelName), x, z, face).map((p) => ({ ...p, g: -2 - i })))];
  // The scaffold is its own thing: none of its planks may run through the building it stands round.
  for (const k of ['seatCamp', 'seatHall', 'seatManor'] as const) out[`${k}+raiseScaffold`] = [...of(k), ...of('raiseScaffold').map((p) => ({ ...p, g: p.g ?? -1 }))];
  // 9g: everything that can be built up, in its scaffold; the great towers with a brazier on top.
  for (const kind of Object.keys(UPGRADES) as BuildingKind[]) {
    const names = kind === 'house' ? HOMES.slice(0, 2).flat() : kind === 'tower' ? (['towerWall', 'towerTimber', 'towerLookout'] as const) : [kind as ModelName];
    for (const k of names) out[`${k}+upScaffold`] = [...of(k), ...of(`upScaffold${BUILDINGS[kind].size}` as ModelName).map((p) => ({ ...p, g: -1 }))];
  }
  for (const k of ['towerWall', 'towerTimber', 'towerLookout'] as const) out[`${k}Great+brazierTop`] = [...of(`${k}Great`), ...lift(of('brazierTop'), BRAZIER_LIFT[k]!)];
  // (The old `tower` model is never drawn: towerLook picks one of the three.)
  for (const [k, y] of Object.entries(BRAZIER_LIFT)) if (k !== 'tower') out[`${k}+brazierTop`] = [...of(k as ModelName), ...lift(of('brazierTop'), y!)];
  // 9b: each crop on a tile of earth inside its fence.
  for (const k of Object.keys(cropModels) as CropModel[]) if (k.startsWith('crop')) out[`field+${k}`] = [...of('fieldSoil'), ...at(of('fieldFence'), 0, -0.92), ...patchesOf(1, 1).flatMap((q) => at(of(k), q.x - 1, q.z - 1))];
  // Wall runs as they're laid: a pier, a run of spans, a pier; a torch or brazier on its parapet.
  // 7m: a stone pier wears its posts and parapets on the sides no wall leaves by; its walls start 0.8 m from its middle, log ones 0.25 m.
  const dressed = (open: [number, number][]): Part[] => [...of('wallPier'), ...pierDress(0, open).flatMap((d) => at(of(d.model), 0, 0, d.ry))];
  out['wallPier'] = dressed([]);
  const pierOf = (pier: ModelName, open: [number, number][]): Part[] => (pier === 'wallPier' ? dressed(open) : of(pier));
  const offOf = (pier: ModelName): number => (pier === 'wallPier' ? 0.8 : 0.25);
  const run = (pier: ModelName, spans: ModelName[]): Part[] => {
    const o = offOf(pier);
    return [...pierOf(pier, [[1, 0]]), ...spans.flatMap((k, i) => at(of(k), o + 0.5 + i, 0)), ...at(pierOf(pier, [[-1, 0]]), spans.length + 2 * o, 0)];
  };
  const stone = run('wallPier', ['wallSpanC', 'wallSpanA', 'wallSpanB', 'wallSpanC', 'wallSpanA', 'wallSpanB']);
  out['stone run'] = stone;
  for (const k of ['wallTorch', 'brazierWall'] as const) out[`stone run+${k}`] = [...stone, ...at(lift(of(k), FIRE_UP[k]), 3.8, -FIRE_OUT[k])];
  // A corner, a T and a crossing.
  for (const [name, ways] of [['corner', [0, 1]], ['tee', [0, 1, 2]], ['cross', [0, 1, 2, 3]]] as const) {
    out[`stone ${name}`] = [...dressed(ways.map((q) => [[1, 0], [0, -1], [-1, 0], [0, 1]][q] as [number, number])), ...ways.flatMap((q) => at([...at(of('wallSpanPlain'), 1.3, 0), ...at(of('wallSpanPlain'), 2.3, 0), ...at(dressed([[-1, 0]]), 3.6, 0)], 0, 0, (q * Math.PI) / 2))];
  }
  out['palisade run'] = run('palisadePier', ['palisadeSpanA', 'palisadeSpanB', 'palisadeSpanA', 'palisadeSpanB']);
  // A tower with walls on all four sides, each ending in a pier. As the game lays them, the span beside a pier or a stone tower has no merlon (`nearTop` in wallRuns.ts).
  const round = (t: ModelName, spans: ModelName[], pier: ModelName): Part[] => [...of(t), ...[0, 1, 2, 3].flatMap((q) => at([...spans.flatMap((k, i) => at(of(k), 1 + i, 0)), ...at(pierOf(pier, [[-1, 0]]), spans.length + 0.5 + offOf(pier), 0)], 0, 0, (q * Math.PI) / 2))];
  for (const k of ['wallSpanA', 'wallSpanB', 'wallSpanC'] as const) out[`towerWall with ${k}`] = round('towerWall', ['wallSpanPlain', k, k, 'wallSpanPlain'], 'wallPier');
  out['towerWall beside wallPier'] = round('towerWall', ['wallSpanPlain', 'wallSpanPlain'], 'wallPier');
  out['towerTimber with palisadeSpanA'] = round('towerTimber', ['palisadeSpanA', 'palisadeSpanB'], 'palisadePier');
  out['towerTimber with palisadeSpanB'] = round('towerTimber', ['palisadeSpanB', 'palisadeSpanA'], 'palisadePier');
  const ends = (k: ModelName): Part[] => [...at(pierOf(k, [[-1, 0]]), 3 + offOf(k), 0), ...at(pierOf(k, [[1, 0]]), -3 - offOf(k), 0)];
  out['gate in stone run'] = [...ends('wallPier'), ...of('gate'), ...of('gateDoorsShut'), ...at(of('wallSpanPlain'), 1.5, 0), ...at(of('wallSpanPlain'), 2.5, 0), ...at(of('wallSpanPlain'), -1.5, 0), ...at(of('wallSpanPlain'), -2.5, 0)];
  out['gate in palisade run'] = [...ends('palisadePier'), ...of('gateTimber'), ...of('gateLeavesShut'), ...at(of('palisadeSpanA'), 1.5, 0), ...at(of('palisadeSpanB'), 2.5, 0), ...at(of('palisadeSpanB'), -1.5, 0), ...at(of('palisadeSpanA'), -2.5, 0)];
  // 7m: the stair tower whole (its panels are never drawn alone): door on either half, doorways, walls run up to them.
  const stair = MODELS as unknown as Parameters<typeof stairTowerParts>[0];
  const joined = (k: number): Part[] => {
    // The wall leaves slot k's face; two spans of it and a pier.
    const [x, z] = SLOTS[k]!;
    const [ox, oz] = outOf(k);
    return at([...at(of('wallSpanPlain'), 0.49, 0), ...at(of('wallSpanPlain'), 1.49, 0), ...at(dressed([[-1, 0]]), 2.79, 0)], x, z, Math.atan2(-oz, ox));
  };
  for (const [name, door, walks] of [['alone', 4, []], ['door B', 5, [2]], ['through', 4, [2, 7]], ['corner', 5, [2, 7]], ['three walls', 4, [2, 6, 7]]] as [string, number, number[]][]) {
    out[`stair tower ${name}`] = stairTowerParts(stair, 0, door, walks);
    if (walks.length) out[`stair tower ${name}+walls`] = [...stairTowerParts(stair, 0, door, walks), ...walks.flatMap(joined)];
  }
  // 7n: the engine tower with its ladders: alone, in a run, on a corner.
  const eng = MODELS as unknown as Parameters<typeof engineTowerParts>[0];
  out['engine tower'] = engineTowerParts(eng);
  out['engine tower in a wall'] = [...engineTowerParts(eng, [4, 5]), ...[2, 7].flatMap(joined)];
  out['engine tower on a corner'] = [...engineTowerParts(eng, [5, 6]), ...[1, 2].flatMap(joined)];
  return out;
}

/**
 * 7n: each engine through a whole shot on its tower, aimed all round: the ballista level
 * and tilted as far as it goes; the parts with where each one is.
 */
export function engineSets(): Record<string, { parts: Part[]; mats: (THREE.Matrix4 | undefined)[] }> {
  const out: Record<string, { parts: Part[]; mats: (THREE.Matrix4 | undefined)[] }> = {};
  const tower = engineTowerParts(MODELS as unknown as Parameters<typeof engineTowerParts>[0]);
  // Only what is near the floor it stands on can touch it.
  const top = (parts: Part[], floor: number): Part[] => parts.filter((p) => p.y + Math.max(p.h, p.w, p.d) > floor - 0.6);
  const roof = top(tower, ROOF);
  const floor = new THREE.Vector3(0, ROOF, 0);
  const looks = (kind: EngineKind): [string, EngineLook][] => {
    const l: [string, EngineLook][] = [0, 0.25, 0.5, 0.75].map((draw) => [`${draw * 100}% drawn`, { kind, draw, armed: false, winding: true, drum: -draw * 14, slope: -0.1 }]);
    l.push(['loaded', { kind, draw: 1, armed: true, winding: false, drum: -14, slope: -0.45 }], ['loosed', { kind, draw: 0, armed: false, winding: false, drum: 0, slope: -0.45 }]);
    return l;
  };
  for (const kind of ['ballista', 'catapult'] as const) {
    looks(kind).forEach(([name, l], i) => {
      for (let a = 0; a < 4; a++) {
        const deg = a * 90 + i * 17;
        const e = engineSolids(l, floor, (deg * Math.PI) / 180);
        out[`${kind} on its tower, ${name}, ${deg}°`] = { parts: [...roof, ...e.parts], mats: [...roof.map(() => undefined), ...e.mats] };
      }
    });
  }
  return out;
}

/** An engine's own clips, and those with its tower (the tower's top, cut off from what holds it, is checked whole in `sets`). */
export function engineProblems(e: { parts: Part[]; mats: (THREE.Matrix4 | undefined)[] }): Problem[] {
  const own = (s?: Solid): boolean => !!s && !!e.mats[s.i];
  return clipProblems(e.parts, e.mats).filter((p) => own(p.a) || own(p.b));
}

/** Pieces that are only ever drawn joined to something else, so parts of them may hang free alone. */
const HANGS = new Set(['gateDoorsOpen', 'gateDoorsShut', 'gateLeavesOpen', 'gateLeavesShut', 'brazierWall', 'brazierTop', 'wallTorch', 'berryFruit', 'berryFruitMore', ...Object.keys(cropModels)]);

export function problemsOf(id: string, parts: Part[]): Problem[] {
  const fx = MODELS[id as ModelName]?.fx ?? [];
  return [...clipProblems(parts).filter((p) => !(p.kind === 'floating' && HANGS.has(id))), ...smokeProblems(parts, fx)];
}

// ---------- whole towns ----------

interface Placed {
  model: string;
  at: THREE.Vector3;
  box: THREE.Box3;
  m: THREE.Matrix4;
  cut?: [number, number];
  solids(): Solid[];
}

/** Walls, gates, towers and what hangs on them are built into each other on purpose: only flicker counts between them. */
const JOINED = /^(wall|palisade|gate|tower|brazier|stair|engine)/;
/** Drawn on one spot as one building (checked in `sets`). */
const STACKED = /^(raiseScaffold|crop\w+)$/;

const partsCache = new Map<string, Part[]>();
const boxCache = new Map<string, THREE.Box3>();
function partsOf(model: string): Part[] {
  let p = partsCache.get(model);
  if (!p) partsCache.set(model, (p = model.startsWith('prop:') ? YARD[model.slice(5) as keyof typeof YARD]() : MODELS[model as ModelName].parts));
  return p;
}

function placedIn(scene: THREE.Scene, s: SimState): Placed[] {
  const out: Placed[] = [];
  const add = (model: string, m: THREE.Matrix4, cut?: [number, number]): void => {
    let b = boxCache.get(model);
    if (!b) {
      b = new THREE.Box3();
      for (const q of solidsOf(partsOf(model))) b.union(q.box);
      boxCache.set(model, b);
    }
    let cache: Solid[] | null = null;
    out.push({ model, m, cut, at: new THREE.Vector3().setFromMatrixPosition(m), box: b.clone().applyMatrix4(m), solids: () => (cache ??= solidsOf(partsOf(model), m, cut)) });
  };
  for (const o of scene.children) {
    const im = o as THREE.InstancedMesh;
    if (!im.isInstancedMesh || !im.name) continue;
    for (let i = 0; i < im.count; i++) {
      const m = new THREE.Matrix4();
      im.getMatrixAt(i, m);
      const cut = im.geometry.getAttribute('cut');
      add(im.name, m, cut && [cut.getX(i), cut.getY(i)]);
    }
  }
  // The trees' trunks, as plain posts (the forest itself is drawn by forest.ts).
  if (!partsCache.has('tree')) partsCache.set('tree', [{ s: 'cyl', x: 0, y: -1, z: 0, w: 0.5, h: 4, d: 0.5, c: 0, n: 6 }]);
  const v = s.territory ? valleyFor(s.seed) : null;
  for (const n of s.nodes) {
    if (n.kind !== 'tree' || n.left <= 0) continue;
    const p = treePos(n, v);
    const near = out.find((q) => q.model.startsWith('prop:') && Math.hypot(q.at.x - p.x, q.at.z - p.z) < 3);
    if (near) add('tree', new THREE.Matrix4().setPosition(p.x, near.at.y, p.z));
  }
  return out;
}

/** 7m (owner: "the staggering as it goes around the corner"): two wall spans that should meet but step, gape or overlap where they do. */
function jointProblems(all: Placed[]): string[] {
  const ends = all.filter((p) => isSpan(p.model)).flatMap((p) => [-0.5, 0.5].map((x) => {
    const pts = new THREE.BufferAttribute(new Float32Array([-0.65, 0, 0.65].flatMap((z) => [x, 0, z])), 3);
    const q = slid(pts, ...(p.cut ?? [0, 0]), p.m);
    return { p, x, v: [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(q, k).applyMatrix4(p.m)) };
  }));
  const piers = all.filter((p) => /Pier$/.test(p.model));
  const out: string[] = [];
  for (const a of ends) {
    if (a.x < 0 || piers.some((p) => Math.hypot(p.at.x - a.v[1]!.x, p.at.z - a.v[1]!.z) < 0.5)) continue;
    // The start of the next span along: the nearest one that isn't beyond a pier, gate or tower.
    const b = ends.filter((e) => e.x < 0 && e.p !== a.p).sort((e, f) => e.v[1]!.distanceTo(a.v[1]!) - f.v[1]!.distanceTo(a.v[1]!))[0];
    if (!b || b.v[1]!.distanceTo(a.v[1]!) > 0.4) continue;
    const off = Math.max(...a.v.map((v, k) => v.distanceTo(b.v[k]!)));
    if (off > 0.01) out.push(`joint     ${(off * 100).toFixed(1)} cm off between ${a.p.model} and ${b.p.model} at (${a.v[1]!.x.toFixed(1)}, ${a.v[1]!.z.toFixed(1)})`);
  }
  return out;
}

/** What runs into what in a town as the game draws it. */
export function townProblems(s: SimState): string[] {
  const scene = new THREE.Scene();
  createTownView(scene).update(s, 1);
  createTownProps(scene).update(s, roadMask(s), 1);
  const all = placedIn(scene, s);
  const out: string[] = [];
  const spot = (p: Placed): string => `${p.model} at (${p.at.x.toFixed(1)}, ${p.at.z.toFixed(1)})`;
  all.sort((a, b) => a.box.min.x - b.box.min.x);
  for (let i = 0; i < all.length; i++) {
    const a = all[i]!;
    for (let j = i + 1; j < all.length && all[j]!.box.min.x < a.box.max.x; j++) {
      const b = all[j]!;
      if (!a.box.intersectsBox(b.box)) continue;
      if (a.model === 'tree' && b.model === 'tree') continue;
      if (a.model.startsWith('berry') && b.model.startsWith('berry')) continue; // 9b: neighbouring bushes grow into one thicket
      if (a.model.startsWith('crop') && b.model.startsWith('crop')) continue; // and a field's plants into one crop
      const stacked = a.at.distanceTo(b.at) < 0.01 && (STACKED.test(a.model) || STACKED.test(b.model));
      if (stacked) continue;
      const joined = JOINED.test(a.model) && JOINED.test(b.model);
      let worst = 0;
      let cm2 = 0;
      let most = 0;
      let what = '';
      for (const p of a.solids()) {
        if (!p.box.intersectsBox(b.box)) continue;
        for (const q of b.solids()) {
          if (!p.box.intersectsBox(q.box)) continue;
          if (joined) {
            const f = flicker(p, q, [...a.solids(), ...b.solids()], Math.max(a.at.y, b.at.y));
            cm2 += f;
            if (f > most) (most = f), (what = `${describe(p)} × ${describe(q)}`);
          }
          // A yard's bare earth may run under a neighbour.
          else if (p.box.max.y - a.at.y > 0.13 && q.box.max.y - b.at.y > 0.13) {
            const g = -gap(p, q, -SINK);
            if (g > SINK && g > worst) (worst = g), (what = `${describe(p)} × ${describe(q)}`);
          }
        }
      }
      if (worst) out.push(`run into  ${(worst * 100).toFixed(0)} cm  ${spot(a)} × ${spot(b)}  ${what}`);
      if (cm2 >= MIN_CM2 * 10) out.push(`flicker   ${cm2.toFixed(0)} cm²  ${spot(a)} × ${spot(b)}  ${what}`);
    }
  }
  out.push(...jointProblems(all));
  for (const d of all) {
    if (JOINED.test(d.model) || d.model === 'tree') continue;
    for (const p of partsOf(d.model)) {
      if (!p.door) continue;
      const room = solidOf(doorRoom(p), -1, d.m);
      for (const o of all) {
        if (o === d || !(o.model.startsWith('prop:') || o.model === 'lamp' || o.model === 'tree') || !o.box.intersectsBox(room.box)) continue;
        if (o.solids().some((q) => q.box.max.y - o.at.y > 0.13 && gap(q, room, -SINK) < -SINK)) out.push(`door      ${spot(d)} blocked by ${spot(o)}`);
      }
    }
  }
  return out;
}

/** The test town, the wall shots' town, and bot towns grown over a few days from different seeds. */
export function* towns(seeds = [1, 2, 3], days = [6, 14, 26]): Generator<[string, SimState]> {
  if (!seeds.length || seeds[0] === 1) {
    yield ['test town', testTown(1)];
    yield ['wall town', wallTown()];
  }
  for (const seed of seeds) {
    const s = createState(seed);
    s.nextRaid = 1e9;
    for (const d of days) {
      while (s.tick < d * DAY_TICKS) step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
      yield [`bot town ${seed}, day ${d}`, s];
    }
  }
}

function main(): void {
  const args = process.argv.slice(2);
  const clan = args.find((a) => a.startsWith('--clan='))?.slice(7);
  if (clan && !isClan(clan)) throw new Error(`no clan ${clan}`);
  if (isClan(clan)) wearClan(clan);
  const ids = args.filter((a) => !a.startsWith('--'));
  const quiet = args.includes('--quiet');
  // --part=2/3: the second of three equal shares of the models, no towns (to run the shares side by side).
  const share = args.find((a) => a.startsWith('--part='))?.slice(7).split('/').map(Number);
  let nth = 0;
  let bad = 0;
  const all: [string, () => Problem[]][] = Object.entries(sets()).map(([id, parts]) => [id, () => problemsOf(id, parts)]);
  for (const [id, e] of Object.entries(engineSets())) all.push([id, () => engineProblems(e)]);
  for (const [id, check] of all) {
    if (ids.length && !ids.some((k) => k === id || (k === 'engines' && /^engine tower| on its tower, /.test(id)))) continue;
    if (share && nth++ % share[1]! !== share[0]! - 1) continue;
    const ps = check();
    bad += ps.length;
    const by = new Map<string, number>();
    for (const p of ps) by.set(p.kind, (by.get(p.kind) ?? 0) + 1);
    console.log(`${id}: ${ps.length ? [...by].map(([k, n]) => `${n} ${k}`).join(', ') : 'ok'}`);
    if (!quiet) for (const p of ps.sort((a, b) => b.size - a.size)) console.log(`  ${line(p)}`);
  }
  if ((!ids.length && !share) || args.includes('--town')) {
    const seeds = args.find((a) => a.startsWith('--seeds='))?.slice(8).split(',').map(Number);
    for (const [name, s] of towns(seeds)) {
      const ps = townProblems(s);
      bad += ps.length;
      console.log(`${name} (${s.buildings.length} buildings): ${ps.length || 'ok'}`);
      if (!quiet) for (const p of ps) console.log(`  ${p}`);
    }
  }
  console.log(bad ? `FAIL: ${bad} problems` : 'PASS');
  if (bad) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
