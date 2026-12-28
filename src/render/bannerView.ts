// 8c: the warlords' banners, one instanced mesh a lord: over each standing stronghold and small camp,
// on the back of one man of each band, in the Great Siege's camp, and those taken from beaten
// warlords, before the main building. unitView.ts calls it. Reads the sim, never writes it.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BUILDINGS, GRID, TILE, type LordId } from '../sim/config.ts';
import { holdIn } from '../sim/holds.ts';
import type { SimState, Unit } from '../sim/types.ts';
import { valleyFor } from '../sim/valley.ts';
import { campLord } from '../sim/warlords.ts';
import type { BannerSpot } from './holdModels.ts';
import { holdBanners } from './holdView.ts';
import { campsOf } from './landSolids.ts';
import { FLAG_GLSL } from './city/moving.ts';
import { windUniforms } from './city/wind.ts';
import { BANNER, bannerParts } from './lordBanners.ts';
import { smoothGeometry } from './props.ts';

const CAP = 48;
/** By a small camp's tents, clear of all of them (the camp's own space). */
const BY_CAMP = [2.75, -0.55] as const;
/** On a man's back: how big, how high its foot is, how far behind him. */
const ON_BACK = { k: 0.5, y: 0.75, back: 0.3, saddle: 0.95 } as const;

type Ground = (x: number, z: number) => number;
/** Is a circle free of stalls, wells and trees? */
type Clear = (x: number, z: number, r: number) => boolean;

/** The captured banners' places: round the main building just off its walls, its front first, then its sides and back, clear of what stands there and not before the door. */
export function trophySpots(state: SimState, ground: Ground, clear: Clear = () => true): BannerSpot[] {
  const b = state.buildings.find((o) => o.kind === 'keep');
  const won = state.warlords.filter((w) => w.beaten);
  if (!b || !won.length) return [];
  const n = BUILDINGS.keep.size;
  const [cx, cz] = [(b.x + n / 2) * TILE, (b.y + n / 2) * TILE];
  const off = (n / 2) * TILE + 0.55;
  const spots: { x: number; z: number; yaw: number }[] = [];
  for (const [dx, dz] of [[0, 1], [1, 0], [-1, 0], [0, -1]] as const) for (const a of [2, -2, 2.9, -2.9, 1.5, -1.5]) {
    const [x, z] = [cx + dx * off + dz * a, cz + dz * off - dx * a];
    const [tx, tz] = [Math.floor(x / TILE), Math.floor(z / TILE)];
    if (tx >= 0 && tz >= 0 && tx < GRID && tz < GRID && !state.grid[tz * GRID + tx]) spots.push({ x, z, yaw: Math.atan2(dx, dz) });
  }
  const out: BannerSpot[] = [];
  for (const w of won) {
    const free = spots.filter((s) => out.every((o) => Math.hypot(o.x - s.x, o.z - s.z) > 2.7));
    const s = free.find((o) => clear(o.x, o.z, 0.7)) ?? free.find((o) => clear(o.x, o.z, 0.2)) ?? free[0];
    if (s) out.push({ lord: w.id, ...s, y: ground(s.x, s.z) - 0.05, k: 0.72 });
  }
  return out;
}

/** Every banner that stands still: strongholds, small camps, the main building's trophies. */
export function standingBanners(state: SimState, ground: Ground, clear?: Clear): BannerSpot[] {
  if (!state.territory || !state.warlords.length) return [];
  const v = valleyFor(state.seed);
  const out = trophySpots(state, ground, clear);
  for (const c of campsOf(state)) {
    const w = campLord(state, c.region);
    if (!w) continue;
    const x = c.x + BY_CAMP[0] * Math.cos(c.turn) + BY_CAMP[1] * Math.sin(c.turn);
    const z = c.z - BY_CAMP[0] * Math.sin(c.turn) + BY_CAMP[1] * Math.cos(c.turn);
    out.push({ lord: w.id, x, y: ground(x, z) - 0.1, z, yaw: c.turn, k: 0.72 });
  }
  for (const w of state.warlords) {
    const r = state.regions[w.region];
    const h = holdIn(v, w.region);
    if (h && !w.beaten && r?.revealed && r.camp === 'held') out.push(...holdBanners(v, h, ground));
  }
  return out;
}

/** Who carries each warlord's banner: he himself where he can be seen (33); else in each of his bands the first man standing, one of the kind he favours if there is one. */
export function bearers(state: SimState): Map<number, LordId> {
  const out = new Map<number, LordId>();
  for (const w of state.warlords) if (w.unit >= 0 && (w.at === 'raid' || state.regions[w.region]?.revealed)) out.set(w.unit, w.id);
  for (const raid of state.raids) {
    if (raid.done) continue;
    const parts = raid.hosts.length ? raid.hosts : raid.lord ? [{ lord: raid.lord, from: 0, to: Infinity }] : [];
    for (const p of parts) {
      if (state.warlords.some((w) => w.id === p.lord && w.at === 'raid' && w.unit >= p.from && w.unit <= p.to)) continue;
      let best: Unit | null = null;
      for (const u of state.units) {
        if (u.kind !== 'raider' || u.raid !== raid.id || u.hp <= 0 || u.id < p.from || u.id > p.to) continue;
        const rank = (o: Unit): number => (o.role === (p.lord === 'rider' ? 'rider' : 'axe') ? 0 : 1);
        if (!best || rank(u) < rank(best) || (rank(u) === rank(best) && u.id < best.id)) best = u;
      }
      if (best) out.set(best.id, p.lord);
    }
  }
  return out;
}

export interface BannerView {
  /** `rev` changes with what `clear` says. */
  begin(state: SimState, clear: Clear, rev: number): void;
  /** After a unit is placed: his lord's banner, if he carries it. */
  carried(u: Unit, pos: THREE.Vector3, yaw: number): void;
  /** `camp`: the banners in a siege army's camp. */
  finish(camp: readonly BannerSpot[]): void;
  setShadows(on: boolean): void;
}

export function createBannerView(scene: THREE.Scene, ground: Ground): BannerView {
  // Flat: the folds take their light from the cloth as it's bent, not as it was cut.
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  // The cloth waves from its pole as the town's flags do (city/moving.ts `flagAt`), both faces and the emblem together.
  mat.onBeforeCompile = (s) => {
    s.uniforms.uCloth = windUniforms.uCloth;
    s.vertexShader = `attribute float hang;\nuniform vec3 uCloth;\n${FLAG_GLSL}\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      if (hang > 0.0) transformed += flagAt(hang, ${BANNER.fly.toFixed(2)}, position.y, uCloth.x + instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 0.4, uCloth.y);`);
  };
  const meshes = new Map<LordId, THREE.InstancedMesh>();
  let shadows = true;
  const meshOf = (lord: LordId): THREE.InstancedMesh => {
    let o = meshes.get(lord);
    if (!o) {
      const { pole, cloth } = bannerParts(lord);
      const [a, b] = [smoothGeometry(pole), smoothGeometry(cloth)];
      a.setAttribute('hang', new THREE.BufferAttribute(new Float32Array(a.attributes.position!.count), 1));
      const y = b.attributes.position!;
      b.setAttribute('hang', new THREE.BufferAttribute(Float32Array.from({ length: y.count }, (_, i) => Math.max(0, y.getX(i) - BANNER.pole)), 1));
      o = new THREE.InstancedMesh(mergeGeometries([a, b])!, mat, CAP);
      o.name = `banner-${lord}`;
      o.frustumCulled = false;
      o.castShadow = shadows;
      o.receiveShadow = true;
      o.count = 0;
      scene.add(o);
      meshes.set(lord, o);
    }
    return o;
  };
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const size = new THREE.Vector3();
  const put = (lord: LordId, x: number, y: number, z: number, yaw: number, k: number, lean = 0): void => {
    const o = meshOf(lord);
    if (o.count < CAP) o.setMatrixAt(o.count++, m.compose(p.set(x, y, z), q.setFromEuler(e.set(lean, yaw, 0, 'YXZ')), size.setScalar(k)));
  };
  let last: SimState | null = null;
  let key = '';
  let still: BannerSpot[] = [];
  let men = new Map<number, LordId>();
  return {
    begin(state, clear, rev) {
      const k = `${rev}|${state.gridRev}|${state.regions.map((r) => `${r.camp[0]}${r.revealed ? 1 : 0}`).join('')}|${state.warlords.map((w) => (w.beaten ? 1 : 0)).join('')}`;
      if (state !== last || k !== key) {
        last = state;
        key = k;
        still = standingBanners(state, ground, clear);
      }
      for (const o of meshes.values()) o.count = 0;
      for (const b of still) put(b.lord, b.x, b.y, b.z, b.yaw, b.k);
      men = bearers(state);
    },
    carried(u, pos, yaw) {
      const lord = men.get(u.id);
      if (!lord) return;
      put(lord, pos.x - Math.sin(yaw) * ON_BACK.back, pos.y + ON_BACK.y + (u.role === 'rider' ? ON_BACK.saddle : 0), pos.z - Math.cos(yaw) * ON_BACK.back, yaw + 0.7, ON_BACK.k, -0.06);
    },
    finish(camp) {
      for (const b of camp) put(b.lord, b.x, b.y, b.z, b.yaw, b.k);
      for (const o of meshes.values()) {
        o.visible = o.count > 0;
        if (o.count) o.instanceMatrix.needsUpdate = true;
      }
    },
    setShadows(on) {
      shadows = on;
      for (const o of meshes.values()) o.castShadow = on;
    },
  };
}
