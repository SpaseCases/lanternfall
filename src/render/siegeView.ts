// 8a: draws the siege: engines (built in camp, rolling, at work, wrecked), ladders, and the camp's
// tents and fire. unitView.ts calls it with each engine as drawn. Reads the sim, never writes it.

import * as THREE from 'three';
import { GRID, RAM, SIEGE, SIEGE_NIGHT, SIEGE_SHOT, TICK_HZ, TILE, type SiegeEngine } from '../sim/config.ts';
import { landBlocked } from '../sim/field.ts';
import { tileIndex } from '../sim/grid.ts';
import { lies } from '../sim/nightCamp.ts';
import type { Ladder, Raid, SimState, Unit } from '../sim/types.ts';
import { groundAt } from './city/terrain.ts';
import { hearthFlame, hearthParts } from './haulModels.ts';
import { warm } from './lean.ts';
import { smoothGeometry } from './props.ts';
import { dockAt, ladderFoot, ladderTilt } from './siegeClimb.ts';
import type { BannerSpot } from './holdModels.ts';
import { bedYaw, campPlan, type CampPlan } from './siegeCamp.ts';
import { COCKED, ENGINE_ROOM, ramSwing, SIEGE_PARTS, siegePieces, throwLook, WHEEL, type SiegePiece } from './siegeModels.ts';

export interface SiegeView {
  begin(state: SimState, alpha: number, dt: number): void;
  /** Where an engine is drawn: it stops at the wall as drawn, and turns slowly. Returns its place and turn through `out` [x, z, yaw]. */
  engine(u: Unit, x: number, z: number, vx: number, vz: number, out: [number, number, number]): void;
  /** After the units: the ladders, the camps, what's left of engines. `clear`: is a circle free of trees and yards. */
  finish(clear: (x: number, z: number, r: number) => boolean, t: number): void;
  setShadows(on: boolean): void;
  /** The camp fires' lights. */
  lights: THREE.Vector3[];
  /** 8c: the warlords' banners in the camp. */
  banners: BannerSpot[];
}

type Name = SiegePiece | 'fire' | 'flame' | 'dust' | 'blanket';
const CAP: Partial<Record<Name, number>> = { blanket: 128, wheel: 64, ladder: 24, rope: 32, dust: 64, tentA: 32, tentB: 32, tentD: 32, tentE: 32, tentF: 32, stakes: 16 };
/** Seconds what's broken lies there, and takes to sink away; an engine takes to come down. */
const LIES = 40, SINK = 3, CRASH = 0.7;
/** 31: weathered wool, one colour a man. */
const WOOL = [0xb98a5e, 0xa89a80, 0xc9ad78, 0x9a8f8c, 0xb5714e, 0xa3a074];
/** 31: a blanket over a man lying on his back, his feet at the origin and his head toward -z: up over his feet, knees and chest, down to the ground at the sides. */
function blanket(): THREE.BufferGeometry {
  const [nx, nz] = [8, 9];
  const at: number[] = [], col: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const [a, k] = [(i / nx) * 2 - 1, j / nz];
    const over = 0.2 + 0.1 * Math.exp(-(((k - 0.06) / 0.08) ** 2)) + 0.05 * Math.sin(k * 9 + 0.6) * (1 - k) + 0.07 * Math.exp(-(((k - 0.9) / 0.2) ** 2));
    const y = over * (1 - Math.abs(a) ** 2.6) * (j === 0 ? 0 : 1) + 0.03;
    at.push(a * (0.44 + 0.04 * Math.sin(k * 7 + a)), y, 0.16 - k * 1.42);
    // A pale stripe near the top edge, and folds in the shade.
    const c = (k > 0.8 && k < 0.92 ? 1.35 : 1) * (0.82 + 0.18 * Math.cos(a * 5 + k * 4)) * (Math.abs(a) > 0.95 ? 0.75 : 1);
    col.push(c, c, c);
  }
  const w = nx + 1;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const p = j * w + i;
    idx.push(p, p + 1, p + w, p + 1, p + w + 1, p + w);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

interface Seen { u: Unit; engine: SiegeEngine; x: number; z: number; yaw: number; roll: number; draw: number; drum: number; bridge: number; built: number; node: number; raid: number; stamp: number }
interface Broken { x: number; z: number; yaw: number; at: number; engine: SiegeEngine }
interface Down { l: Ladder; at: number }
interface Camp { raid: number; plan: CampPlan; gone: number }

export function createSiegeView(scene: THREE.Scene): SiegeView {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const meshes = new Map<Name, THREE.InstancedMesh>();
  const mesh = (name: Name, geo: THREE.BufferGeometry, m: THREE.Material, shadow = true): void => {
    const o = new THREE.InstancedMesh(geo, m, CAP[name] ?? 12);
    o.frustumCulled = false;
    o.castShadow = shadow && shadows;
    o.receiveShadow = shadow;
    o.count = 0;
    warm(o);
    scene.add(o);
    meshes.set(name, o);
  };
  // 13: built a piece a frame from the start of the game (all of them when the first engine came was a stop of a quarter of a second).
  let shadows = true;
  const toBuild: (() => void)[] = [
    ...(Object.keys(SIEGE_PARTS) as SiegePiece[]).map((k) => () => mesh(k, smoothGeometry(SIEGE_PARTS[k]()), mat)),
    () => mesh('fire', smoothGeometry(hearthParts()), mat),
    () => mesh('blanket', blanket(), mat),
    () => mesh('flame', smoothGeometry(hearthFlame()), new THREE.MeshBasicMaterial({ vertexColors: true }), false),
    () => mesh('dust', new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0xc9b896, transparent: true, opacity: 0.6, depthWrite: false }), false),
  ];
  /** Whatever isn't built yet, at once: a siege is here. */
  const build = (): void => {
    for (const make of toBuild.splice(0)) make();
  };
  const col = new THREE.Color();
  /** `tint`: given for every one of a piece, or none. */
  const put = (name: Name, m: THREE.Matrix4, tint?: number): void => {
    const o = meshes.get(name)!;
    if (o.count >= o.instanceMatrix.count) return;
    if (tint !== undefined) o.setColorAt(o.count, col.setHex(tint));
    o.setMatrixAt(o.count++, m);
  };

  let s: SimState | null = null;
  let alpha = 1;
  let dt = 0;
  let time = 0;
  let stamp = 0;
  const seen = new Map<number, Seen>();
  const wrecks: Broken[] = [];
  const ladders = new Map<number, Ladder>();
  const down: Down[] = [];
  const camps: Camp[] = [];
  const lights: THREE.Vector3[] = [];
  const banners: BannerSpot[] = [];
  const raids = new Map<number, Raid>();
  const m = new THREE.Matrix4();
  const w = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const pos = new THREE.Vector3();
  const size = new THREE.Vector3(1, 1, 1);

  /** On the ground, tipped with the land under its length and breadth. */
  const stand = (x: number, z: number, yaw: number, half: number, k = 1, lower = 0, roll = 0): THREE.Matrix4 => {
    const [sx, cz] = [Math.sin(yaw), Math.cos(yaw)];
    const at = (f: number, r: number): number => groundAt(x + sx * f + cz * r, z + cz * f - sx * r);
    const [f, b, l, r] = [at(half, 0), at(-half, 0), at(0, half * 0.7), at(0, -half * 0.7)];
    // (Order YXZ: turned, then nose up or down, then to the side.)
    q.setFromEuler(e.set(-Math.atan2(f - b, 2 * half), yaw, Math.atan2(l - r, 1.4 * half) + roll, 'YXZ'));
    return w.compose(pos.set(x, (f + b) / 2 - lower, z), q, size.set(k, k, k));
  };
  /** The land to pitch on: open, dry, off the trees. */
  const openAt = (st: SimState, land: ArrayLike<number>, x: number, z: number, R: number): boolean => {
    for (const [dx, dz] of [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]] as const) {
      const [tx, tz] = [Math.floor((x + dx) / TILE), Math.floor((z + dz) / TILE)];
      if (tx < 0 || tz < 0 || tx >= GRID || tz >= GRID) return false;
      const t = tileIndex(tx, tz);
      if (land[t] || st.grid[t]) return false;
    }
    return true;
  };
  /** The camp, clear of the engines being built. */
  const pitch = (st: SimState, raid: Raid, clear: (x: number, z: number, r: number) => boolean): Camp => {
    const goal = st.buildings.find((b) => b.id === raid.target) ?? st.buildings.find((b) => b.kind === 'keep');
    const land = landBlocked(st);
    // 31: and off the guards' round.
    // (A builder's pile lies up to 4 m beside each engine.)
    const works = st.units.filter((u) => u.kind === 'ram' && u.raid === raid.id);
    const free = (x: number, z: number, R: number): boolean => openAt(st, land, x, z, R) && clear(x, z, R) && Math.abs(Math.hypot(x - raid.gx, z - raid.gz) - SIEGE_NIGHT.ring) > R + 0.6 && !works.some((u) => Math.hypot(u.x - x, u.z - z) < ENGINE_ROOM[u.engine || 'ram'] + R + 2.2);
    const toTown = goal ? Math.atan2((goal.x + 1.5) * TILE - raid.gx, (goal.y + 1.5) * TILE - raid.gz) : 0;
    return { raid: raid.id, plan: campPlan({ pick: raid.siege + (st.seed % 97) + (raid.twin >= 0 && raid.twin < raid.id ? 1 : 0), x: raid.gx, z: raid.gz, toTown, men: raid.men, hosts: raid.hosts.map((h) => h.lord), free }), gone: 0 };
  };
  const puffs = (x: number, z: number, t: number, big: number): void => {
    if (t > 1.6) return;
    const k = t / 1.6;
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4;
      const far = big * (0.4 + (i % 3) * 0.3) * (1 - (1 - k) ** 3);
      const r = big * 0.42 * Math.min(1, k * 6) * (1 - k * k);
      const [px, pz] = [x + Math.sin(a) * far, z + Math.cos(a) * far];
      put('dust', m.compose(pos.set(px, groundAt(px, pz) + 0.3 + k * 0.8, pz), q.identity(), size.set(r, r * 0.8, r)));
    }
  };

  return {
    lights,
    banners,
    begin(state, al, d) {
      if (state !== s) {
        s = state;
        seen.clear();
        ladders.clear();
        wrecks.length = down.length = camps.length = 0;
      }
      alpha = al;
      dt = d;
      stamp++;
      raids.clear();
      for (const r of state.raids) if (!r.done) raids.set(r.id, r);
      toBuild.shift()?.();
      for (const o of meshes.values()) o.count = 0;
      lights.length = banners.length = 0;
    },
    engine(u, x, z, vx, vz, out) {
      if (toBuild.length) build();
      const engine = u.engine || 'ram';
      const raid = raids.get(u.raid);
      let o = seen.get(u.id);
      if (!o) seen.set(u.id, (o = { u, engine, x, z, yaw: NaN, roll: 0, draw: 1, drum: 0, bridge: 0, built: 0, node: u.node, raid: u.raid, stamp }));
      const speed = Math.hypot(vx, vz);
      // The way it faces: where it rolls, what it throws at, the wall it's docked at, else the town.
      let face = NaN;
      const mark = u.plant >= 0 && (engine === 'catapult' || engine === 'trebuchet') ? [((u.plant % GRID) + 0.5) * TILE, (Math.floor(u.plant / GRID) + 0.5) * TILE] : null;
      if (speed > 0.12) face = Math.atan2(vx, vz);
      else if (mark) face = Math.atan2(mark[0]! - x, mark[1]! - z);
      else if (Number.isNaN(o.yaw)) {
        const goal = s!.buildings.find((b) => b.id === raid?.target) ?? s!.buildings.find((b) => b.kind === 'keep');
        face = goal ? Math.atan2((goal.x + 1.5) * TILE - x, (goal.y + 1.5) * TILE - z) : 0;
      }
      const climb = engine === 'tower' ? raid?.climbs.find((c) => c.tower === u.id && c.t >= 0) : undefined;
      let near = 0;
      if (climb) {
        // The last metres: to the wall as it's drawn, square to it.
        const d = Math.hypot(((climb.g % GRID) + 0.5) * TILE - x, (Math.floor(climb.g / GRID) + 0.5) * TILE - z);
        near = Math.max(0, Math.min(1, 1 - (d - 0.3) / 4));
        if (near > 0) {
          const dock = dockAt(climb.t, climb.g);
          x += (dock.x - x) * near;
          z += (dock.z - z) * near;
          face = Number.isNaN(face) || near > 0.4 ? dock.yaw : face;
        }
      }
      if (Number.isNaN(o.yaw)) o.yaw = face;
      else if (!Number.isNaN(face)) o.yaw += wrap(face - o.yaw) * (1 - Math.exp(-dt / 0.7));
      const ahead = (x - o.x) * Math.sin(o.yaw) + (z - o.z) * Math.cos(o.yaw);
      if (Math.abs(ahead) < 2) o.roll += ahead / WHEEL;
      o.x = x;
      o.z = z;
      o.u = u;
      o.stamp = stamp;
      const docked = climb && s!.ladders.some((l) => l.tower === u.id) && near > 0.85;
      o.bridge = Math.max(0, Math.min(1, o.bridge + (docked ? dt / 0.8 : -dt / 0.8)));
      const ago = alpha - 1;
      o.built = u.timer > 0 ? Math.min(0.99, 1 - (u.timer - ago) / SIEGE.build[engine]) : 1;
      let arm = COCKED;
      if (o.built === 1 && (engine === 'catapult' || engine === 'trebuchet')) {
        const def = SIEGE_SHOT[engine];
        arm = throwLook(engine, u.attackCd - ago, def.reloadTicks, Math.max(0, u.node), u.dest >= 0);
        // Another mark sets the reload anew: the arm never jumps up but to throw, and only winds down at a winding pace.
        const threw = u.node !== o.node && !arm.swinging;
        if (arm.swinging || threw || arm.after < 1) o.draw = arm.draw;
        else o.draw = Math.max(o.draw, Math.min(arm.draw, o.draw + dt * 0.4));
        if (!arm.swinging) o.node = u.node;
        arm = { ...arm, draw: o.draw, armed: arm.armed && (arm.swinging || o.draw > 0.97) };
      }
      stand(x, z, o.yaw, engine === 'trebuchet' ? 3 : 1.4);
      for (const p of siegePieces({ engine, built: o.built, roll: o.roll, swing: engine === 'ram' ? ramSwing(u.attackCd - ago - 1, RAM.attackTicks) : 0, bridge: o.bridge * o.bridge, arm })) put(p.piece, m.multiplyMatrices(w, p.m));
      out[0] = x;
      out[1] = z;
      out[2] = o.yaw;
    },
    finish(clear, t) {
      if (!s) return;
      const st = s;
      const gap = Math.max(0, Math.min(1, t - time));
      time = t;
      // An engine that's gone while its army fights on was broken; one whose army has left just isn't there.
      for (const [id, o] of seen) {
        if (o.stamp === stamp) continue;
        seen.delete(id);
        const dead = o.u.hp <= 0;
        if (dead || st.raids.some((r) => r.id === o.raid && !r.leaving)) wrecks.push({ x: o.x, z: o.z, yaw: o.yaw, at: t, engine: o.engine });
      }
      for (let i = wrecks.length - 1; i >= 0; i--) {
        const o = wrecks[i]!;
        const age = t - o.at;
        if (age > LIES + SINK || age < 0) {
          wrecks.splice(i, 1);
          continue;
        }
        const big = o.engine === 'trebuchet' ? 1.7 : o.engine === 'tower' ? 1.45 : 1.05;
        if (age < CRASH) {
          // It leans over and comes down.
          const k = (age / CRASH) ** 2;
          stand(o.x, o.z, o.yaw, 1.4, 1, k * (o.engine === 'ram' || o.engine === 'catapult' ? 1.2 : 2.6), k * 0.5);
          for (const p of siegePieces({ engine: o.engine, built: 1, roll: 0, swing: 0, bridge: 0, arm: { ...COCKED, armed: false } })) put(p.piece, m.multiplyMatrices(w, p.m));
        } else put('wreck', stand(o.x, o.z, o.yaw, 1.2, big, 0.9 * Math.max(0, (age - LIES) / SINK) * big));
        puffs(o.x, o.z, age, big * 2);
      }
      // Ladders; one that's broken lies where it fell.
      const lay = (l: Ladder, tilt: number, sunk = 0): void => {
        const f = ladderFoot(l.t, l.g);
        // Flat, it lies on the land, not through it.
        put('ladder', m.compose(pos.set(f.x, f.y + 0.06 - sunk, f.z), q.setFromEuler(e.set(-tilt, f.yaw, 0, 'YXZ')), size.set(1, 1, 1)));
      };
      if (st.ladders.length && toBuild.length) build();
      for (const l of st.ladders) if (l.tower < 0) {
        ladders.set(l.id, l);
        lay(l, ladderTilt(l, ladderFoot(l.t, l.g).lean, alpha - 1));
      }
      for (const [id, l] of ladders) if (!st.ladders.some((o) => o.id === id)) {
        ladders.delete(id);
        down.push({ l, at: t });
      }
      for (let i = down.length - 1; i >= 0; i--) {
        const age = t - down[i]!.at;
        if (age > LIES + SINK || age < 0) down.splice(i, 1);
        else lay(down[i]!.l, ladderTilt({ down: Math.max(1, SIEGE.lies - age * TICK_HZ), raising: 0, shove: 0 }, 0.25), 0.4 * Math.max(0, (age - LIES) / SINK));
      }
      // The camp stands until its army is gone.
      for (const r of raids.values()) if (r.siege && r.phase !== 'march' && r.gx >= 0 && !camps.some((c) => c.raid === r.id)) {
        if (toBuild.length) build();
        camps.push(pitch(st, r, clear));
      }
      for (let i = camps.length - 1; i >= 0; i--) {
        const c = camps[i]!;
        const on = raids.has(c.raid);
        if (!on) c.gone += gap;
        const sunk = Math.max(0, c.gone - LIES) / SINK;
        if (sunk >= 1) {
          camps.splice(i, 1);
          continue;
        }
        for (const o of c.plan.items) put(o.piece, w.compose(pos.set(o.x, groundAt(o.x, o.z) - 0.05 - sunk * 2.9, o.z), q.setFromEuler(e.set(0, o.yaw, 0)), size.setScalar(o.size)), o.tint);
        for (const b of c.plan.banners) banners.push({ ...b, y: groundAt(b.x, b.z) - 0.05 - sunk * 6, k: 0.8 });
        for (const [k, o] of c.plan.fires.entries()) {
          const y = groundAt(o.x, o.z);
          put('fire', w.compose(pos.set(o.x, y - sunk, o.z), q.identity(), size.setScalar(o.size)));
          if (!on) continue;
          const f = 1 + 0.12 * Math.sin(t * 9.1 + i + k * 2) + 0.08 * Math.sin(t * 14.7 + 1 + k);
          put('flame', w.compose(pos.set(o.x, y + 0.1, o.z), q.setFromEuler(e.set(0, 0.25 * Math.sin(t * 2.3 + k), 0)), size.set(o.size * 1.1, o.size * 1.2 * f, o.size * 1.1)));
          lights.push(new THREE.Vector3(o.x, y + 0.8, o.z));
        }
      }
      // 31: the sleepers' blankets.
      for (const r of raids.values()) if (r.camp?.asleep) {
        const beds = new Set(r.camp.beds.map((b) => b.id));
        for (const u of st.units) if (beds.has(u.id) && u.hp > 0 && lies(r, u)) put('blanket', w.compose(pos.set(u.x, groundAt(u.x, u.z), u.z), q.setFromEuler(e.set(0, bedYaw(r, u), 0)), size.setScalar(1)), WOOL[u.id % WOOL.length]!);
      }
      for (const o of meshes.values()) {
        if (!o.count) continue;
        o.instanceMatrix.needsUpdate = true;
        if (o.instanceColor) o.instanceColor.needsUpdate = true;
      }
    },
    setShadows(on) {
      shadows = on;
      for (const [k, o] of meshes) if (k !== 'flame' && k !== 'dust') o.castShadow = on;
    },
  };
}
