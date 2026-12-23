// 7n: the engines on the towers as drawn: their pieces (engineModels.ts), the bolts and stones in the
// air, the dust where a stone comes down, and what the crew are seen doing. Reads the sim, never writes it.

import * as THREE from 'three';
import { BUILDINGS, DT, ENGINE, GRID, SIEGE_SHOT, TICK_HZ, TILE } from '../sim/config.ts';
import { crewSpot, engineSpot } from '../sim/engines.ts';
import { ROOF } from '../sim/stairTower.ts';
import type { Building, Shot, SimState, Unit } from '../sim/types.ts';
import { tileIndex, tileOfMetres } from '../sim/grid.ts';
import { climbTicks, deckTile, edgeOf, engineTowerAt, standAt } from '../sim/walks.ts';
import { LADDER } from './city/stairTower.ts';
import { groundAt } from './city/terrain.ts';
import { ENGINE_PARTS, engineLook, enginePieces, SCALE, walkClear, windSpot, type EnginePiece } from './engineModels.ts';
import { smoothGeometry } from './props.ts';
import { LEAVES, STONE } from './siegeModels.ts';

/** How long a stone's dust hangs (s), and its puffs and chips. */
const DUST = 1.1;
const PUFFS = 9;
const CHIPS = 6;
const CAP = 256;

/** How one of the crew stands: moved `dx, dz` from the sim's place, facing `face`, at what. */
export interface CrewPose {
  dx: number;
  dz: number;
  face: number;
  act: 'wind' | 'watch' | 'duck';
}

export interface EngineView {
  /** Once a frame, before the units. `alpha`: how far between the last two ticks. */
  update(state: SimState, alpha: number, dt: number): void;
  /** One of an engine's crew at their place, or null (on the way, or not one). */
  crew(state: SimState, u: Unit): CrewPose | null;
  setShadows(on: boolean): void;
}

/** (7r: or in a bucket line.) A villager on the way to an engine, at it, or still coming down: drawn where the sim has them. */
export const atEngine = (u: Unit): boolean => u.kind === 'villager' && (u.task === 'crew' || u.task === 'bucket' || u.tw >= 0 || !!u.up || u.climbTo >= 0);

/** Someone on an engine tower's ladder: where, how high over the ground at its foot (their feet), facing the rungs. */
export interface OnLadder {
  x: number;
  z: number;
  /** 0 at the foot to 1 on the roof: how much of the roof's own ground (its footing) counts. */
  up: number;
  h: number;
  face: number;
}
/** 7n: a unit going up or down an engine tower's ladder: to its foot, up the rungs, over the parapet into their corner. */
export function ladderAt(s: SimState, u: Unit): OnLadder | null {
  if (u.climbTo < 0 || u.tw >= 0) return null;
  const roof = u.up ? deckTile(s, u.x, u.z, edgeOf(u)) : u.climbTo;
  const b = engineTowerAt(s, roof);
  if (!b) return null;
  const [cx, cz] = standAt(s, roof);
  const [mx, mz] = [((roof % GRID) + 0.5) * TILE, (Math.floor(roof / GRID) + 0.5) * TILE];
  const [fx, fz] = u.up ? standAt(s, u.climbTo) : [u.x, u.z];
  // Straight out of the face the foot lies beyond.
  const foot = u.up ? u.climbTo : tileIndex(tileOfMetres(u.x), tileOfMetres(u.z));
  const ox = (foot % GRID) - (roof % GRID);
  const oz = Math.floor(foot / GRID) - Math.floor(roof / GRID);
  const left = Math.max(0, Math.min(1, u.climb / climbTicks(s, u)));
  const q = u.up ? left : 1 - left;
  // How far out of the face the rungs are at a height, and a body's breadth more.
  const out = (h: number): number => TILE / 2 + LADDER.foot - (LADDER.lean * (h + LADDER.down)) / LADDER.top + 0.3;
  const over = ROOF + 0.92;
  const face = Math.atan2(-ox, -oz);
  const mix = (x0: number, z0: number, x1: number, z1: number, k: number, h: number, up: number): OnLadder => ({ x: x0 + (x1 - x0) * k, z: z0 + (z1 - z0) * k, h, up, face });
  const rung = (h: number): [number, number] => [mx + ox * out(h), mz + oz * out(h)];
  if (q < 0.08) return mix(fx, fz, ...rung(0), q / 0.08, 0, 0);
  if (q < 0.84) {
    const h = (over * (q - 0.08)) / 0.76;
    return { x: rung(h)[0], z: rung(h)[1], h, up: h / over, face };
  }
  const k = (q - 0.84) / 0.16;
  return mix(...rung(over), cx, cz, Math.min(1, k * 1.25), ROOF + 0.92 * (1 - Math.max(0, (k - 0.7) / 0.3)), 1);
}

interface Aim {
  tick: number;
  from: number;
  yaw: number;
  slope0: number;
  slope: number;
  /** How the stand was set down. */
  stand: number;
}
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** The floor under an engine as drawn. */
export function engineFloor(b: Building, footing: (x: number, z: number, size: number) => [number, number]): THREE.Vector3 {
  const at = engineSpot(b);
  return new THREE.Vector3(at.x, footing(b.x * TILE, b.y * TILE, BUILDINGS[b.kind].size * TILE)[0] + at.floor, at.z);
}

export function createEngineView(scene: THREE.Scene, footing: (x: number, z: number, size: number) => [number, number]): EngineView {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const dustMat = new THREE.MeshLambertMaterial({ color: 0xc9b896, transparent: true, opacity: 0.6, depthWrite: false });
  const meshes = new Map<EnginePiece | 'puff' | 'chip' | 'flame', THREE.InstancedMesh>();
  const mk = (name: EnginePiece | 'puff' | 'chip' | 'flame', geo: THREE.BufferGeometry, m: THREE.Material): void => {
    const mesh = new THREE.InstancedMesh(geo, m, CAP);
    mesh.frustumCulled = false;
    mesh.castShadow = name !== 'puff' && name !== 'flame';
    mesh.receiveShadow = mesh.castShadow;
    mesh.count = 0;
    mesh.visible = false;
    scene.add(mesh);
    meshes.set(name, mesh);
  };
  for (const k of Object.keys(ENGINE_PARTS) as EnginePiece[]) mk(k, smoothGeometry(ENGINE_PARTS[k]()), mat);
  mk('puff', new THREE.IcosahedronGeometry(1, 1), dustMat);
  mk('chip', smoothGeometry(ENGINE_PARTS.stone()), mat);
  // 7r: the flames round a burning shot, and the trail it drags.
  mk('flame', new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.8, 0.16), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  const put = (name: EnginePiece | 'puff' | 'chip' | 'flame', m: THREE.Matrix4): void => {
    const mesh = meshes.get(name)!;
    if (mesh.count < CAP) mesh.setMatrixAt(mesh.count++, m);
  };

  let world: SimState | null = null;
  const aims = new Map<number, Aim>();
  /** Each shot's tower's footing: shots fly over flat ground in the sim. */
  const bases = new Map<number, number>();
  /** How far each of the crew has stepped in to the windlass (0 to 1). */
  const steps = new Map<number, number>();
  let gone = 0;
  let share = 1;
  const m = new THREE.Matrix4();
  const w = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const lit = new THREE.Vector3();
  const size = new THREE.Vector3(SCALE, SCALE, SCALE);
  const Z = new THREE.Vector3(0, 0, 1);
  const X = new THREE.Vector3(1, 0, 0);

  const aimOf = (s: SimState, b: Building): { yaw: number; slope: number; stand: number } => {
    const e = b.engine!;
    const yaw = Math.atan2(e.ax, e.az);
    let a = aims.get(b.id);
    if (!a) aims.set(b.id, (a = { tick: s.tick, from: yaw, yaw, slope0: e.slope, slope: e.slope, stand: yaw }));
    if (a.tick !== s.tick) {
      a.from = a.yaw;
      a.slope0 = a.slope;
      a.yaw = yaw;
      a.slope = e.slope;
      a.tick = s.tick;
    }
    return { yaw: a.from + wrap(a.yaw - a.from) * share, slope: a.slope0 + (a.slope - a.slope0) * share, stand: a.stand };
  };
  /** 8a: the besiegers' stones: from the land under their engine to the land they come down on, and leaving from the arm's end, higher than the sim's. */
  const foeLift = (b: Shot): number => {
    let base = bases.get(b.id);
    if (base === undefined) bases.set(b.id, (base = groundAt(b.x, b.z)));
    const def = SIEGE_SHOT[b.foe || 'catapult'];
    const left = (b.vy + Math.sqrt(b.vy * b.vy + 2 * ENGINE.catapult.gravity * Math.max(0, b.y))) / ENGINE.catapult.gravity;
    const k = Math.min(1, Math.max(0, 1 - left / def.flight));
    return base + (groundAt(b.x + b.vx * left, b.z + b.vz * left) - base) * k + (LEAVES[b.foe || 'catapult'] - def.height) * (1 - k) ** 3;
  };
  /** The land under a shot: from its tower's footing to where it will come down, evenly by how far along it is. */
  const lift = (s: SimState, b: Shot): number => {
    if (b.foe) return foeLift(b);
    let base = bases.get(b.id);
    if (base === undefined) {
      const t = s.buildings.find((o) => o.id === b.from);
      bases.set(b.id, (base = t ? footing(t.x * TILE, t.y * TILE, BUILDINGS[t.kind].size * TILE)[0] : groundAt(b.x, b.z)));
    }
    const def = ENGINE[b.kind];
    let left: number;
    let k: number;
    if (b.kind === 'catapult') {
      left = (b.vy + Math.sqrt(b.vy * b.vy + 2 * ENGINE.catapult.gravity * Math.max(0, b.y))) / ENGINE.catapult.gravity;
      k = 1 - left / ENGINE.catapult.flight;
    } else {
      left = b.vy < -0.1 ? Math.max(0, b.y) / -b.vy : 1;
      k = 1 - b.y / (ROOF + def.height);
    }
    k = Math.min(1, Math.max(0, k));
    return base + (groundAt(b.x + b.vx * left, b.z + b.vz * left) - base) * k;
  };

  return {
    update(s, alpha, dt) {
      if (s !== world) {
        world = s;
        aims.clear();
        bases.clear();
        steps.clear();
      }
      share = alpha;
      gone = dt;
      for (const mesh of meshes.values()) mesh.count = 0;
      for (const b of s.buildings) {
        const e = b.engine;
        if (!e) {
          aims.delete(b.id);
          continue;
        }
        const a = aimOf(s, b);
        const look = engineLook({ ...e, slope: a.slope }, s.tick, alpha - 1);
        w.makeRotationY(a.yaw).setPosition(engineFloor(b, footing));
        for (const p of enginePieces(look, a.stand - a.yaw)) put(p.piece, m.multiplyMatrices(w, p.m));
      }
      const back = DT * (1 - alpha);
      size.set(SCALE, SCALE, SCALE);
      for (const b of s.shots) {
        dir.set(b.vx, b.vy, b.vz);
        pos.set(b.x, b.y + lift(s, b), b.z).addScaledVector(dir, -back);
        if (b.lit) {
          const gap = (b.kind === 'ballista' ? 0.5 : 0.42) / dir.length();
          for (let i = 0; i < 6; i++) {
            const r = (b.kind === 'ballista' ? 0.2 : 0.42) * (1 - i / 7) * (0.85 + 0.3 * Math.abs(Math.sin(s.tick * 1.7 + i * 2)));
            put('flame', m.compose(lit.copy(pos).addScaledVector(dir, -gap * i), q.identity(), size.set(r, r, r)));
          }
          size.set(SCALE, SCALE, SCALE);
        }
        if (b.kind === 'ballista') {
          // The sim's point is its head end.
          dir.normalize();
          q.setFromUnitVectors(Z, dir);
          put('bolt', m.compose(pos.addScaledVector(dir, -ENGINE.ballista.muzzle), q, size));
        } else put('stone', m.compose(pos, q.setFromAxisAngle(X, (s.tick + alpha) * 0.12 + b.id), b.foe ? size.setScalar(STONE[b.foe]) : size.setScalar(SCALE)));
      }
      if (bases.size > s.shots.length + 32) for (const id of [...bases.keys()]) if (!s.shots.some((b) => b.id === id)) bases.delete(id);
      for (const o of s.bursts) {
        const t = (s.tick - o.tick + alpha - 1) / TICK_HZ;
        if (t < 0 || t > DUST) continue;
        const g = groundAt(o.x, o.z);
        const k = t / DUST;
        const out = 1 - (1 - k) ** 3;
        for (let i = 0; i < PUFFS; i++) {
          const an = i * 2.4 + o.tick;
          const far = i === 0 ? 0 : (1.1 + (i % 3) * 0.45) * out;
          const r = (i === 0 ? 0.8 : 0.42 + (i % 4) * 0.09) * Math.min(1, k * 7) * (1 - k * k);
          put('puff', m.compose(pos.set(o.x + Math.sin(an) * far, g + 0.2 + out * (0.35 + (i % 3) * 0.35), o.z + Math.cos(an) * far), q.identity(), size.set(r, r * 0.8, r)));
        }
        // The stone breaks: its pieces hop out and lie till the dust is gone.
        for (let i = 0; i < CHIPS; i++) {
          const an = i * 1.05 + o.tick * 0.7;
          const far = (0.7 + (i % 3) * 0.55) * Math.min(1, t * 2.6);
          const up = Math.max(0, t * (4 - (i % 3)) - t * t * 9.8);
          const c = SCALE * (0.3 + (i % 3) * 0.14) * Math.min(1, (DUST - t) * 6);
          put('chip', m.compose(pos.set(o.x + Math.sin(an) * far, groundAt(o.x + Math.sin(an) * far, o.z + Math.cos(an) * far) + 0.12 + up, o.z + Math.cos(an) * far), q.setFromAxisAngle(X, up * 5 + i), size.set(c, c, c)));
        }
      }
      for (const mesh of meshes.values()) {
        mesh.visible = mesh.count > 0;
        if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
      }
    },
    crew(s, u) {
      if (u.task !== 'crew' || u.job < 0) return null;
      const b = s.buildings.find((o) => o.id === u.job);
      const e = b?.engine;
      if (!b || !e || u.climbTo >= 0) return null;
      const i = b.workers.indexOf(u.id);
      const [px, pz] = crewSpot(s, b, i);
      if (!u.up || Math.hypot(u.x - px, u.z - pz) > 0.5) return null;
      const at = engineSpot(b);
      const a = aimOf(s, b);
      const look = engineLook(e, s.tick, share - 1);
      const [sin, cos] = [Math.sin(a.yaw), Math.cos(a.yaw)];
      // Into the engine's own space: to its side, and along its aim.
      const own = (x: number, z: number): [number, number] => [(x - at.x) * cos - (z - at.z) * sin, (x - at.x) * sin + (z - at.z) * cos];
      const me = own(px, pz);
      const other = own(...crewSpot(s, b, 1 - i));
      // Each has the windlass's end on their own side of the other.
      const goal = windSpot(e.kind, me[0] > other[0] || (me[0] === other[0] && i > 0) ? 1 : -1);
      const reach = walkClear(e.kind, me, goal, 0.2);
      const winding = reach && e.load > 0 && look.winding && !look.armed;
      const duck = e.kind === 'ballista' && me[1] / (Math.hypot(...me) || 1) > 0.8 && (e.loaded || (e.shot >= 0 && s.tick - e.shot < TICK_HZ / 2));
      const now = steps.get(u.id) ?? 0;
      const next = now + Math.sign((winding ? 1 : 0) - now) * Math.min(Math.abs((winding ? 1 : 0) - now), gone * 1.2);
      steps.set(u.id, next);
      const [gx, gz] = [(goal[0] - me[0]) * next, (goal[1] - me[1]) * next];
      // At the windlass's end they face along its axle; ducking, away from the bolt.
      const inward = a.yaw - (Math.sign(goal[0]) * Math.PI) / 2;
      return { dx: gx * cos + gz * sin, dz: -gx * sin + gz * cos, face: winding ? inward : duck ? Math.atan2(px - at.x, pz - at.z) + Math.PI : a.yaw, act: duck ? 'duck' : winding && next > 0.9 ? 'wind' : 'watch' };
    },
    setShadows(on) {
      for (const [k, mesh] of meshes) if (k !== 'puff' && k !== 'flame') mesh.castShadow = on;
    },
  };
}
