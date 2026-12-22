// Villagers and raiders as animated crowds (src/render/crowd.ts, characters baked by
// tools/bake-characters.ts), torch-bearing raiders at night (M3c: a baked variant with the
// torch in the fist), test rams and arrows as
// instanced boxes, all drawn between the last two sim ticks so motion is smooth.
// Render-only "extras" (a knight squad for the M3 look shots) never touch the sim.

import * as THREE from 'three';
import { groundAt } from './city/terrain.ts';
import { footingSpan } from './townView.ts';
import { deckTile, heightOf } from '../sim/walks.ts';
import type { Building, SimState, Squad, Unit } from '../sim/types.ts';
import { BUILDINGS, GRID, RAIDER_MELEE, TICK_HZ, TILE } from '../sim/config.ts';

const RAIDER_WINDUP = RAIDER_MELEE.windup;
import { CLIP, createCrowd, loadCrowd, type ClipName, type Crowd, type CrowdData } from './crowd.ts';
import { BODY_SCALE, bodyFor, TORCH_BODY, tintFor, type Role } from './castLooks.ts';
import { personOf, VILLAGER_BODIES, VILLAGER_FALLBACK, type Person } from './villagerLooks.ts';
import { actRate, panics, villagerGait, type Haul } from './villagerActs.ts';
import { createLife, yardAt, type Life } from './villagerLife.ts';
import { createHearth } from './hearth.ts';
import { VCLIP } from '../data/villagerClips.ts';
import type { Kit } from './props.ts';
import { createCarts } from './carts.ts';
import { rollOn } from './haulModels.ts';
import { hash2 } from '../sim/rng.ts';
import { carriesTorch } from '../sim/lights.ts';
import { ATTACK, createMotion, ease, gait, wrap, type Motion } from './motion.ts';

export interface Extra {
  /** A body, or a role ('raider', 'knight', 'villager': a mix of its bodies picked by index) unless `exact`. */
  kind: Char;
  exact?: boolean;
  x: number;
  z: number;
  yaw: number;
  clip: ClipName;
}

export interface UnitView {
  /** Call just before each sim step: remembers where everything was. */
  beforeStep(state: SimState): void;
  /** animTime: seconds of animation (render clock times game speed). `eye`: the camera, for the villagers' light bodies. */
  update(state: SimState, alpha: number, daylight: number, animTime: number, eye?: THREE.Vector3): void;
  /** 4c: every look draws the low-poly people (the voxel look keeps only the world as voxels). */
  setKit(kit: Kit): Promise<void>;
  extras: Extra[];
  /** 7g: load a body that isn't loaded with the cast (the animals); resolves once it can draw. */
  wantBody(ch: Char): Promise<void>;
  /** Whether crowds cast shadows (M3 measurement). */
  setShadows(on: boolean): void;
  /** Night glow points (torches), world positions. */
  torchPoints: THREE.Vector3[];
  crowdTriangles(): number;
  /** A unit's position between its last two ticks (M4: the first-person camera rides it). */
  lerpPosition(id: number, x: number, z: number, alpha: number, simOnly?: boolean): [number, number];
  /** First person (M4): the general's own body isn't drawn (the camera is in his head). */
  hideGeneral: boolean;
  /** Round 5: bodies, obstacles and gaits (render only). */
  motion: Motion;
  /** What the villagers are seen doing, and where their hearth is (render only). */
  life: Life;
}

// 4b part 2: the code-built cast, several bodies per role (src/render/castLooks.ts picks one per unit).
const CHARS = [
  'raider', 'raider-brute', 'raider-scout', 'raider-chief', 'raider-torch', 'raider-scout-torch',
  'knight', 'knight-sergeant', 'knight-captain', 'knight-spear', 'knight-archer',
  'general', 'general-axe', 'general-bow',
  // 7g: animals and riders (tools/bake-animals.ts); loaded only when asked for (`wantBody`), until 7h puts them in the sim.
  'horse', 'horse-knight', 'stag', 'doe', 'cow', 'bull',
] as const;
/** The villagers (villagerLooks.ts): each body, and its light version for far away. */
const VILLAGERS = VILLAGER_BODIES.map((b) => `villager-${b.name}`);
const FILES: string[] = [...CHARS, ...VILLAGERS, ...VILLAGERS.map((v) => `${v}-far`)];
const LAZY = new Set<string>(['horse', 'horse-knight', 'stag', 'doe', 'cow', 'bull']);
/** 7g: the animals (and riders): lazy bodies that play animal clips. */
export const isAnimal = (kind: string): boolean => LAZY.has(kind);
/** Bodies every kit must have; the others fall back to their role's first body until baked. */
const REQUIRED = new Set<string>(['raider', 'knight', VILLAGER_FALLBACK, 'general', 'general-axe', 'general-bow']);
const ROLES = new Set<string>(['raider', 'knight', 'villager']);
/** A body's file name; 'villager' on its own is the role, a mix of its bodies. */
export type Char = (typeof CHARS)[number] | 'villager' | `villager-${string}`;
/** The general's model for the weapon in his hands (M4). */
const GENERAL_CHAR = { sword: 'general', axe: 'general-axe', bow: 'general-bow' } as const;

/**
 * The torch's flame tip in the torch-bearer's model space (metres; +Y up, +Z forward, +X the
 * figure's right), averaged over the run and chop clips. `node tools/bake-characters.ts
 * --only=raider-torch` prints it: copy the printed value here after a bake.
 * (Estimate from the pinned-arm directions until the first bake.)
 */
const TORCH_TIP: Partial<Record<string, THREE.Vector3>> = {
  'raider-torch': new THREE.Vector3(0.211, 1.553, 0.234),
  'raider-scout-torch': new THREE.Vector3(0.211, 1.553, 0.234),
};

function boxMesh(scene: THREE.Scene, w: number, h: number, d: number, y: number, mat: THREE.Material, cap: number, shadow = true): THREE.InstancedMesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(0, y, 0);
  const mesh = new THREE.InstancedMesh(geo, mat, cap);
  mesh.frustumCulled = false;
  mesh.castShadow = shadow;
  mesh.count = 0;
  scene.add(mesh);
  return mesh;
}

export function createUnitView(scene: THREE.Scene): UnitView {
  const CAP = 4096;
  const carts = createCarts(scene); // M5
  const hearth = createHearth(scene);
  const crowds = new Map<string, Crowd>();
  const cache = new Map<string, CrowdData>();
  const counts: Record<string, number> = Object.fromEntries(FILES.map((c) => [c, 0]));
  const people = new Map<number, Person>();
  /** The villager with this id (worked out once). */
  const personFor = (id: number): Person => {
    let p = people.get(id);
    if (!p) people.set(id, (p = personOf(id)));
    return p;
  };
  let lastSwing = -1;
  /** False until raider-torch.bin is baked: torch-bearers then fall back to the plain raider and a loose torch box. */
  let torchModel = false;
  const tint: number[] = [0, 0, 0, 0];
  const size = new THREE.Vector3();
  /** The body to draw: the wanted one if its file loaded, else the role's first body. */
  const have = (ch: string): string => (crowds.has(ch) ? ch : ch.startsWith('raider') ? 'raider' : ch.startsWith('knight') ? 'knight' : ch.startsWith('villager') ? VILLAGER_FALLBACK : ch);
  /** Compose a unit's matrix with its body's render-only size. */
  const place = (ch: string): void => {
    const k = BODY_SCALE[ch] ?? 1;
    m.compose(pos, q, size.set(k, k, k));
  };
  const torchPoints: THREE.Vector3[] = [];
  const squadById = new Map<number, Squad>();
  const soldiers: Unit[] = [];
  const foes: Unit[] = [];
  let shadows = true;
  const extras: Extra[] = [];
  const phase = (id: number): number => ((Math.imul(id, 2654435761) >>> 0) / 4294967296) * 4;
  // Fallback only (no raider-torch.bin yet): M3b's loose torch box beside the body.
  const torchMat = new THREE.MeshLambertMaterial({ color: 0x5a3a1e, transparent: true });
  const torches = boxMesh(scene, 0.12, 0.5, 0.12, 0, torchMat, CAP, false);
  const tip = new THREE.Vector3();
  const rams = boxMesh(scene, 1.4, 1.3, 2.8, 0.65, new THREE.MeshLambertMaterial({ color: 0x6b4a2b }), 64);
  const arrows = boxMesh(scene, 0.07, 0.07, 1.0, 0, new THREE.MeshBasicMaterial({ color: 0x2a2018 }), CAP, false);

  let prev = new Map<number, number[]>();
  let spare = new Map<number, number[]>();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  const pos = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const Z = new THREE.Vector3(0, 0, 1);

  const put = (ch: string, m4: THREE.Matrix4, clip: number, start: number, loop: boolean, rate = 1, tints?: number[], fadeFrom = -1, fadeAt = 0): void => {
    const c = crowds.get(ch);
    const n = counts[ch]!;
    if (!c || n >= c.mesh.instanceMatrix.count) return;
    counts[ch] = n + 1;
    c.set(n, m4, clip, start, loop, rate, tints, fadeFrom, fadeAt);
  };
  /** A villager's full body near the camera, the light one far off (with a little slack, so nobody flickers). */
  const lodOf = (body: string, d2: number, near: boolean): string => (d2 < (near ? NEAR_OUT : NEAR_IN) ** 2 || !crowds.has(`${body}-far`) ? body : `${body}-far`);
  let loading: Promise<void> | null = null;
  /** Loads every character file (4c: the same files in every look) and makes its crowd. */
  const wanted = new Set<string>();
  const loadCast = async (): Promise<void> => {
    const base = import.meta.env.BASE_URL;
    const datas = await Promise.all(
      FILES.map(async (ch) => {
        if (LAZY.has(ch) && !wanted.has(ch)) return null;
        const url = `${base}units/${ch}.bin`;
        let d = cache.get(url);
        if (!d) {
          try {
            d = await loadCrowd(url);
          } catch (err) {
            if (REQUIRED.has(ch)) throw err;
            return null; // not baked yet
          }
          cache.set(url, d);
        }
        return d;
      }),
    );
    torchModel = datas[FILES.indexOf('raider-torch')] !== null;
    FILES.forEach((ch, i) => {
      crowds.get(ch)?.dispose();
      crowds.delete(ch);
      const d = datas[i];
      if (!d) return;
      const folk = ch.startsWith('villager');
      crowds.set(ch, createCrowd(scene, d, folk ? VILLAGER_CAP : CAP, true, { smooth: folk && !ch.endsWith('-far') }));
      crowds.get(ch)!.mesh.castShadow = shadows;
    });
  };
  /** 7g: load a lazy body (an animal) and make its crowd. */
  const wantBody = async (ch: Char): Promise<void> => {
    if (crowds.has(ch)) return;
    wanted.add(ch);
    const url = `${import.meta.env.BASE_URL}units/${ch}.bin`;
    let d = cache.get(url);
    if (!d) cache.set(url, (d = await loadCrowd(url)));
    if (crowds.has(ch)) return;
    crowds.set(ch, createCrowd(scene, d, CAP, true));
    crowds.get(ch)!.mesh.castShadow = shadows;
  };
  const motion = createMotion();
  /** What the villagers are seen doing: walking the sim's trail, working, resting, running for shelter. */
  const life = createLife((x, z, r) => motion.obstacles.clear(x, z, r), () => motion.obstacles.rev);
  /** The ground speeds a villager's clips were baked at. */
  const pacesOf = (body: string): { walk: number; run: number } => {
    const clips = crowds.get(have(body))?.data.clips;
    return { walk: clips?.[VCLIP.walk]?.speed ?? 1.1, run: clips?.[VCLIP.run]?.speed ?? 3 };
  };
  const byId = new Map<number, Building>();
  let lastAnim = 0;

  return {
    extras,
    wantBody,
    torchPoints,
    hideGeneral: false,
    motion,
    life,
    lerpPosition(id, x, z, alpha, simOnly = false) {
      const p = prev.get(id);
      const lx = p ? p[0]! + (x - p[0]!) * alpha : x;
      const lz = p ? p[1]! + (z - p[1]!) * alpha : z;
      if (simOnly) return [lx, lz];
      // Round 5: plus the push that keeps the body out of trees, props and walls.
      const b = motion.body(id);
      return b ? [lx + b.ox, lz + b.oz] : [lx, lz];
    },
    setShadows(on) {
      shadows = on;
      for (const c of crowds.values()) c.mesh.castShadow = on;
      carts.setShadows(on);
      hearth.setShadows(on);
    },
    crowdTriangles() {
      let n = 0;
      for (const ch of FILES) n += (crowds.get(ch)?.data.triangles ?? 0) * counts[ch]!;
      return n;
    },
    setKit(_kit) {
      // 4c (owner: the voxel people were "too voxeled"): one set of character files for every
      // look, so they load once and a look change keeps the crowds as they are.
      loading ??= loadCast().catch((err: unknown) => {
        loading = null;
        throw err;
      });
      return loading;
    },
    beforeStep(state) {
      motion.tick(state);
      life.tick(state);
      motion.obstacles.fire = life.hearth();
      const next = spare;
      next.clear();
      for (const u of state.units) {
        const a = prev.get(u.id);
        if (a) {
          a[0] = u.x;
          a[1] = u.z;
          next.set(u.id, a);
        } else next.set(u.id, [u.x, u.z]);
      }
      for (const a of state.arrows) next.set(a.id, [a.x, a.z, a.y]);
      for (const a of state.bolts) next.set(a.id, [a.x, a.z, a.y]);
      spare = prev;
      prev = next;
    },
    update(state, alpha, daylight, animTime, eye) {
      let nt = 0;
      for (const ch of FILES) counts[ch] = 0;
      let nm = 0;
      const torchesOn = daylight < 0.6;
      const gone = Math.max(0, animTime - lastAnim);
      const dt = Math.min(0.1, gone);
      lastAnim = animTime;
      byId.clear();
      for (const b of state.buildings) byId.set(b.id, b);
      const genUnit = state.units.find((o) => o.kind === 'general');
      // M7: the squads by id, and the soldiers and their foes (for facing who they fight).
      squadById.clear();
      for (const sq of state.squads) squadById.set(sq.id, sq);
      soldiers.length = 0;
      foes.length = 0;
      for (const o of state.units) {
        if (o.hp <= 0) continue;
        if (o.kind === 'soldier') soldiers.push(o);
        else if (o.kind === 'raider' || o.kind === 'ram') foes.push(o);
      }
      life.move(state, Math.min(1, gone));
      motion.place(state, (u) => this.lerpPosition(u.id, u.x, u.z, alpha, true), dt, (id) => life.at(id));
      const turn = ease(dt, 0.09);
      for (const u of state.units) {
        const own = u.kind === 'villager' ? life.at(u.id) : undefined;
        if (own ? own.hidden : u.task === 'sheltered') continue;
        const gen = u.kind === 'general' ? state.general : null;
        if (gen && this.hideGeneral) continue;
        // 6d: a camp's bandits stay hidden while their region is unexplored (the camp is too).
        if (u.camp >= 0 && state.regions[u.camp]?.revealed === false) continue;
        const b = motion.body(u.id);
        if (!b) continue;
        const x = b.x;
        const z = b.z;
        // Round 2: feet on the land. 7j: up top, on the floor (over the building's footing).
        let bob = feetAt(state, u, x, z);
        const yard = own ? yardAt(state, x, z) : null;
        if (yard) bob += Math.max(0, footingSpan(yard.x, yard.z, yard.size)[0] + yard.floor - bob) * yard.on;
        const speed = Math.hypot(b.vx, b.vz);
        const moving = b.clip === CLIP.walk || b.clip === CLIP.run;
        /** Where it wants to face; NaN keeps the last facing. */
        let face = NaN;
        const step = gait(speed, moving, u.kind === 'raider' ? Infinity : 2.6);
        const loopGait = (): void => {
          if (step) motion.play(b, step.clip, step.rate, true, animTime, false, animTime - phase(u.id));
          else motion.play(b, CLIP.idle, 1, true, animTime, false, animTime - phase(u.id));
          if (step) face = Math.atan2(b.vx, b.vz);
        };
        if (gen) {
          if (gen.swingTick !== lastSwing) {
            lastSwing = gen.swingTick;
            if (gen.swing >= 0) motion.play(b, CLIP.chop, 1, false, animTime, true);
          }
          if (gen.swing >= 0) motion.play(b, CLIP.chop, 1, false, animTime, false);
          else loopGait();
          face = Math.atan2(gen.fx, gen.fz);
          b.yaw = face; // the player's facing, exactly
        } else if (u.kind === 'villager') {
          // Where they are and what they're at comes from villagerLife.ts, which follows the sim's villager.
          if (own?.act) motion.play(b, VCLIP[own.act], actRate(own.act, hash2(u.id, 3)), true, animTime, false, animTime - phase(u.id));
          else {
            const who = personFor(u.id);
            const g = villagerGait(own?.speed ?? 0, b.clip, HAULS[own?.load ?? 0], pacesOf(who.body), who.size, own?.scared, panics(u.id));
            motion.play(b, g.clip, g.rate, true, animTime, false, animTime - phase(u.id));
          }
          face = own?.face ?? NaN;
          // A walker takes a corner in a step or so, not on the spot.
          if (!Number.isNaN(b.yaw)) b.yaw += wrap(face - b.yaw) * ease(dt, own?.scared ? 0.1 : 0.2);
          if (!Number.isNaN(b.yaw)) face = NaN;
        } else if (u.kind === 'ram') {
          face = speed > 0.05 ? Math.atan2(b.vx, b.vz) : NaN;
        } else if (u.kind === 'soldier') {
          // M7: a blow (or an archer's shot) plays the strike once; otherwise the gait. He faces
          // the foe he's fighting, else where he walks, else his squad's front.
          const sq = squadById.get(u.squad);
          const archer = sq?.type === 'archer';
          const cd = archer && u.attackCd === 0 ? u.timer : u.attackCd;
          if (cd > b.cd) motion.play(b, CLIP.chop, 1, false, animTime, true);
          b.cd = cd;
          const striking = b.clip === CLIP.chop && animTime - b.start < STRIKE_SECONDS;
          if (!striking) loopGait();
          const foe = nearestOf(foes, u.x, u.z, archer ? 24 : 4.5);
          if (foe && (striking || !step)) face = Math.atan2(foe.x - u.x, foe.z - u.z);
          else if (!step && sq) face = Math.atan2(sq.fx, sq.fz);
        } else if (u.attackCd > 0 && soldiers.length && nearestOf(soldiers, u.x, u.z, RAIDER_MELEE.reach + 0.6)) {
          // M7: a raider fighting a soldier swings on the sim's blows and faces him.
          const foe = nearestOf(soldiers, u.x, u.z, RAIDER_MELEE.reach + 0.6)!;
          motion.wallAttack(b, u, animTime);
          face = Math.atan2(foe.x - u.x, foe.z - u.z);
        } else if (u.timer > 0) {
          // Against the general (M4): the wind-up's blow lands as the sim's does.
          if (u.timer === RAIDER_WINDUP) motion.play(b, CLIP.chop, ATTACK.impact / (RAIDER_WINDUP / TICK_HZ), false, animTime, true);
          else motion.play(b, CLIP.chop, b.rate, false, animTime, false);
          if (genUnit) face = Math.atan2(genUnit.x - u.x, genUnit.z - u.z);
        } else if (u.timer < 0) {
          motion.play(b, CLIP.idle, 1, true, animTime, false); // staggered
        } else if (u.attackCd > 0 && speed < 0.8) {
          // Pushed back out of reach by the crowd: wait a step behind instead of swinging at air.
          const t = nearestBuilding(state, u.x, u.z, byId);
          if (t && reachOf(t, x, z) > 1.4) {
            b.cd = u.attackCd;
            motion.play(b, CLIP.idle, 1, true, animTime, false);
          } else motion.wallAttack(b, u, animTime);
          if (t) face = faceBuilding(t, x, z);
        } else {
          b.cd = u.attackCd;
          loopGait();
        }
        if (!Number.isNaN(face)) b.yaw = Number.isNaN(b.yaw) ? face : b.yaw + wrap(face - b.yaw) * turn;
        const yaw = Number.isNaN(b.yaw) ? 0 : b.yaw;
        q.setFromEuler(e.set(0, yaw, 0));
        pos.set(x, bob, z);
        m.compose(pos, q, one);
        if (gen) {
          put(GENERAL_CHAR[gen.weapon], m, b.clip, b.start, b.loop, b.rate);
        } else if (u.kind === 'villager') {
          const who = personFor(u.id);
          const full = have(who.body);
          const d2 = eye ? eye.distanceToSquared(pos) : 0;
          const body = lodOf(full, d2, b.near);
          b.near = body === full;
          m.compose(pos, q, size.set(who.size, who.size, who.size));
          // The crate and the cart are where the baked hands are, so they take the body's size too.
          b.cart = own && !own.act && own.load === 2 ? rollOn(b.cart, x, z, yaw, who.size) : undefined;
          if (own && b.cart) carts.cart(m, own.goods, b.cart.roll);
          else if (own && !own.act && own.load === 1) carts.crate(m, own.goods);
          const c = crowds.get(body);
          if (c) {
            if (b.shown !== b.clip) {
              b.fadeFrom = b.shown < 0 ? -1 : b.frame;
              b.fadeAt = animTime;
              b.shown = b.clip;
            }
            b.frame = c.frameAt(b.clip, b.start, b.loop, b.rate, animTime);
            put(body, m, b.clip, b.start, b.loop, b.rate, who.tints, b.fadeFrom, b.fadeAt);
          }
        } else if (u.kind === 'ram') {
          if (nm >= 64) continue;
          rams.setMatrixAt(nm++, m);
        } else if (u.kind === 'soldier') {
          // M7: swordsmen wear the knights' bodies; spearmen and archers their own (until baked, a knight's).
          const type = squadById.get(u.squad)?.type ?? 'sword';
          const body = type === 'sword' ? have(bodyFor('knight', u.id)) : have(type === 'spear' ? 'knight-spear' : 'knight-archer');
          place(body);
          put(body, m, b.clip, b.start, b.loop, b.rate, tintFor(body, u.id, tint));
        } else {
          // 4c: only bodies baked with a torch version (reaver, scout) carry one at night; a brute
          // or chief keeps his own body and goes without (before, he switched to the reaver's).
          let body = have(bodyFor('raider', u.id));
          const torchBody = TORCH_BODY[body];
          // 7i: the sim's rule (`carriesTorch`), so what's lit on screen is what the towers can see.
          const bearer = carriesTorch(state, u) && torchBody !== undefined && (!torchModel || crowds.has(torchBody as Char));
          if (bearer && torchModel) body = torchBody as Char;
          place(body);
          put(body, m, b.clip, b.start, b.loop, b.rate, tintFor(body.replace(/-torch$/, ''), u.id, tint));
          if (bearer && torchModel) {
            // The glow sits at the baked torch's flame tip (times the body's size).
            const k = BODY_SCALE[body] ?? 1;
            (torchPoints[nt++] ??= new THREE.Vector3()).copy(tip.copy(TORCH_TIP[body]!).multiplyScalar(k).applyQuaternion(q)).add(pos);
          } else if (bearer) {
            pos.set(x - Math.cos(yaw) * 0.38, bob + 1.35, z + Math.sin(yaw) * 0.38);
            m.compose(pos, q, one);
            (torchPoints[nt] ??= new THREE.Vector3()).set(pos.x, pos.y + 0.32, pos.z);
            torches.setMatrixAt(nt++, m);
          }
        }
      }
      let na = 0;
      for (const a of [...state.arrows, ...state.bolts]) {
        if (na >= CAP) break;
        const p = prev.get(a.id);
        const px = p ? p[0]! : a.x;
        const pz = p ? p[1]! : a.z;
        const py = p ? p[2]! : a.y;
        pos.set(px + (a.x - px) * alpha, py + (a.y - py) * alpha, pz + (a.z - pz) * alpha);
        // The sim's arrow height is over flat ground; lift it by the land under it.
        pos.y += groundAt(pos.x, pos.z);
        dir.set(a.x - px, a.y - py, a.z - pz);
        if (dir.lengthSq() > 1e-8) q.setFromUnitVectors(Z, dir.normalize());
        m.compose(pos, q, one);
        arrows.setMatrixAt(na++, m);
      }
      extras.forEach((ex, i) => {
        q.setFromEuler(e.set(0, ex.yaw, 0));
        pos.set(ex.x, groundAt(ex.x, ex.z), ex.z);
        const id = i + 7919;
        let body = have(!ex.exact && ROLES.has(ex.kind) ? bodyFor(ex.kind as Role, id) : ex.kind);
        if (body.startsWith('villager')) {
          const k = personOf(id, body).size;
          body = lodOf(body, eye ? eye.distanceToSquared(pos) : 0, false);
          m.compose(pos, q, size.set(k, k, k));
        } else place(body);
        put(body, m, CLIP[ex.clip], ex.clip === 'death' ? 0 : -phase(id), ex.clip !== 'death', 1, tintFor(body.replace(/-(torch|far)$/, ''), id, tint));
        // Line-up checks: a torch-bearer extra glows at its tip at night, like a raid's.
        const tipAt = TORCH_TIP[body];
        if (tipAt && torchModel && torchesOn) (torchPoints[nt++] ??= new THREE.Vector3()).copy(tip.copy(tipAt).multiplyScalar(BODY_SCALE[body] ?? 1).applyQuaternion(q)).add(pos);
      });
      for (const ch of FILES) {
        const c = crowds.get(ch);
        if (!c) continue;
        c.finish(counts[ch]!);
        c.setTime(animTime);
      }
      carts.finish();
      const fire = life.hearth();
      hearth.update(fire, fire ? groundAt(fire.x, fire.z) : 0, animTime);
      if (fire) (torchPoints[nt] ??= new THREE.Vector3()).copy(hearth.light);
      torches.count = torchModel ? 0 : nt;
      torchPoints.length = nt + (fire ? 1 : 0);
      arrows.count = na;
      rams.count = nm;
      for (const mesh of [torches, rams, arrows]) mesh.instanceMatrix.needsUpdate = true;
      torchMat.opacity = Math.min(1, (0.6 - daylight) / 0.3);
    },
  };
}

/** Villagers nearer than this (m) get their full body; past NEAR_OUT they go back to the light one. */
const NEAR_IN = 24;
const NEAR_OUT = 28;
const HAULS = ['', 'crate', 'cart'] as const satisfies readonly Haul[];
/** Room for this many of each villager body. */
const VILLAGER_CAP = 1024;

/** M7: how long a soldier's strike or shot plays before he goes back to his gait (s). */
const STRIKE_SECONDS = 0.9;

/** M7: the nearest of `list` within r of (x, z), or null. */
function nearestOf(list: Unit[], x: number, z: number, r: number): Unit | null {
  let best: Unit | null = null;
  let bd = r * r;
  for (const o of list) {
    const d = (o.x - x) ** 2 + (o.z - z) ** 2;
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}

/** Round 5: the facing from (x, z) toward the nearest point of a building's footprint. */
function faceBuilding(b: Building, x: number, z: number): number {
  const size = BUILDINGS[b.kind].size;
  const px = Math.min((b.x + size) * TILE, Math.max(b.x * TILE, x));
  const pz = Math.min((b.y + size) * TILE, Math.max(b.y * TILE, z));
  if (Math.abs(px - x) < 1e-3 && Math.abs(pz - z) < 1e-3) return Math.atan2((b.x + size / 2) * TILE - x, (b.y + size / 2) * TILE - z);
  return Math.atan2(px - x, pz - z);
}

/** Round 5: how far (x, z) is from a building's footprint, in metres. */
function reachOf(b: Building, x: number, z: number): number {
  const size = BUILDINGS[b.kind].size;
  const dx = Math.max(b.x * TILE - x, 0, x - (b.x + size) * TILE);
  const dz = Math.max(b.y * TILE - z, 0, z - (b.y + size) * TILE);
  return Math.hypot(dx, dz);
}

/** The building on the tiles round (x, z) whose footprint is nearest. */
function nearestBuilding(state: SimState, x: number, z: number, byId: Map<number, Building>): Building | null {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(z / TILE);
  let best: Building | null = null;
  let bd = Infinity;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const gx = tx + dx;
      const gy = ty + dy;
      if (gx < 0 || gy < 0 || gx >= GRID || gy >= GRID) continue;
      const id = state.grid[gy * GRID + gx];
      if (!id) continue;
      const b = byId.get(id);
      if (!b) continue;
      const cx = (gx + 0.5) * TILE;
      const cz = (gy + 0.5) * TILE;
      const d = (cx - x) ** 2 + (cz - z) ** 2;
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
  }
  return best;
}

/** 7j: where a unit's feet are: the land, or a wall walk's or a tower's floor over its footing (eased on a ladder). */
export function feetAt(state: SimState, u: Unit, x: number, z: number): number {
  const g = groundAt(x, z);
  const h = heightOf(state, u);
  if (h <= 0) return g;
  const t = u.climbTo >= 0 && !u.up ? u.climbTo : deckTile(state, u.x, u.z);
  if (t < 0) return g + h;
  const base = footingSpan((t % GRID) * TILE, Math.floor(t / GRID) * TILE, TILE)[0];
  return Math.max(g, base) + h;
}
