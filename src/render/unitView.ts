// Villagers and raiders as animated crowds (src/render/crowd.ts, characters baked by
// tools/bake-characters.ts), torch-bearing raiders at night (M3c: a baked variant with the
// torch in the fist), test rams and arrows as
// instanced boxes, all drawn between the last two sim ticks so motion is smooth.
// Render-only "extras" (a knight squad for the M3 look shots) never touch the sim.

import * as THREE from 'three';
import { groundAt } from './city/terrain.ts';
import type { SimState } from '../sim/types.ts';
import { CLIP, createCrowd, loadCrowd, type ClipName, type Crowd, type CrowdData } from './crowd.ts';
import type { Kit } from './props.ts';

export interface Extra {
  kind: 'knight' | 'raider' | 'raider-torch' | 'villager';
  x: number;
  z: number;
  yaw: number;
  clip: ClipName;
}

export interface UnitView {
  /** Call just before each sim step: remembers where everything was. */
  beforeStep(state: SimState): void;
  /** animTime: seconds of animation (render clock times game speed). */
  update(state: SimState, alpha: number, daylight: number, animTime: number): void;
  setKit(kit: Kit): Promise<void>;
  extras: Extra[];
  /** Whether crowds cast shadows (M3 measurement). */
  setShadows(on: boolean): void;
  /** Night glow points (torches), world positions. */
  torchPoints: THREE.Vector3[];
  crowdTriangles(): number;
}

const CHARS = ['knight', 'raider', 'raider-torch', 'villager'] as const;
type Char = (typeof CHARS)[number];

/**
 * The torch's flame tip in the torch-bearer's model space (metres; +Y up, +Z forward, +X the
 * figure's right), averaged over the run and chop clips. `node tools/bake-characters.ts
 * --only=raider-torch` prints it: copy the printed value here after a bake.
 * (Estimate from the pinned-arm directions until the first bake.)
 */
const TORCH_TIP = new THREE.Vector3(-0.32, 2.0, 0.33);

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
  const loads = boxMesh(scene, 0.5, 0.35, 0.5, 1.95, new THREE.MeshLambertMaterial({ color: 0x9a6a3a }), CAP);
  const crowds = new Map<Char, Crowd>();
  const cache = new Map<string, CrowdData>();
  const counts: Record<Char, number> = { knight: 0, raider: 0, 'raider-torch': 0, villager: 0 };
  /** False until raider-torch.bin is baked: torch-bearers then fall back to the plain raider and a loose torch box. */
  let torchModel = false;
  /** Per unit: current clip and when it started (anim seconds). */
  const clips = new Map<number, [number, number]>();
  const torchPoints: THREE.Vector3[] = [];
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
  /** Last facing per unit, so one that stops (to hit a wall) keeps facing it. */
  const yaws = new Map<number, number>();
  let spare = new Map<number, number[]>();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  const pos = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const Z = new THREE.Vector3(0, 0, 1);

  const put = (ch: Char, m4: THREE.Matrix4, clip: number, start: number, loop: boolean): void => {
    const c = crowds.get(ch);
    if (!c || counts[ch] >= CAP) return;
    c.set(counts[ch]++, m4, clip, start, loop);
  };
  const clipFor = (id: number, want: number, t: number, sync: boolean): number => {
    const cur = clips.get(id);
    if (cur && cur[0] === want) return cur[1];
    const start = sync ? t : t - phase(id);
    clips.set(id, [want, start]);
    return start;
  };

  return {
    extras,
    torchPoints,
    setShadows(on) {
      shadows = on;
      for (const c of crowds.values()) c.mesh.castShadow = on;
    },
    crowdTriangles() {
      let n = 0;
      for (const ch of CHARS) n += (crowds.get(ch)?.data.triangles ?? 0) * counts[ch];
      return n;
    },
    async setKit(kit) {
      const base = import.meta.env.BASE_URL;
      const datas = await Promise.all(
        CHARS.map(async (ch) => {
          const url = `${base}units/${ch}${kit === 'voxel' ? '-voxel' : ''}.bin`;
          let d = cache.get(url);
          if (!d) {
            try {
              d = await loadCrowd(url);
            } catch (err) {
              if (ch !== 'raider-torch') throw err;
              return null; // not baked yet
            }
            cache.set(url, d);
          }
          return d;
        }),
      );
      torchModel = datas[CHARS.indexOf('raider-torch')] !== null;
      CHARS.forEach((ch, i) => {
        crowds.get(ch)?.dispose();
        crowds.delete(ch);
        const d = datas[i];
        if (!d) return;
        crowds.set(ch, createCrowd(scene, d, CAP, true));
        crowds.get(ch)!.mesh.castShadow = shadows;
      });
    },
    beforeStep(state) {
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
      spare = prev;
      prev = next;
    },
    update(state, alpha, daylight, animTime) {
      let nl = 0;
      let nt = 0;
      counts.knight = 0;
      counts.raider = 0;
      counts['raider-torch'] = 0;
      counts.villager = 0;
      let nm = 0;
      const torchesOn = daylight < 0.6;
      for (const u of state.units) {
        if (u.task === 'sheltered') continue;
        const p = prev.get(u.id);
        const px = p ? p[0]! : u.x;
        const pz = p ? p[1]! : u.z;
        const x = px + (u.x - px) * alpha;
        const z = pz + (u.z - pz) * alpha;
        const dx = u.x - px;
        const dz = u.z - pz;
        const moving = dx * dx + dz * dz > 1e-6;
        // Round 2: feet on the land.
        const bob = groundAt(x, z);
        const yaw = moving ? Math.atan2(dx, dz) : (yaws.get(u.id) ?? 0);
        if (moving) yaws.set(u.id, yaw);
        q.setFromEuler(e.set(0, yaw, 0));
        pos.set(x, bob, z);
        m.compose(pos, q, one);
        if (u.kind === 'villager') {
          const want = moving ? CLIP.walk : u.task === 'work' ? CLIP.chop : CLIP.idle;
          put('villager', m, want, clipFor(u.id, want, animTime, want === CLIP.chop), true);
          if (u.carry > 0) loads.setMatrixAt(nl++, m);
        } else if (u.kind === 'ram') {
          if (nm >= 64) continue;
          pos.set(x, bob, z);
          m.compose(pos, q, one);
          rams.setMatrixAt(nm++, m);
        } else {
          const want = moving ? CLIP.run : CLIP.chop;
          const bearer = torchesOn && u.id % 3 === 0;
          put(bearer && torchModel ? 'raider-torch' : 'raider', m, want, clipFor(u.id, want, animTime, false), true);
          if (bearer && torchModel) {
            // The glow sits at the baked torch's flame tip.
            (torchPoints[nt++] ??= new THREE.Vector3()).copy(tip.copy(TORCH_TIP).applyQuaternion(q)).add(pos);
          } else if (bearer) {
            pos.set(x - Math.cos(yaw) * 0.38, bob + 1.35, z + Math.sin(yaw) * 0.38);
            m.compose(pos, q, one);
            (torchPoints[nt] ??= new THREE.Vector3()).set(pos.x, pos.y + 0.32, pos.z);
            torches.setMatrixAt(nt++, m);
          }
        }
      }
      let na = 0;
      for (const a of state.arrows) {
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
        m.compose(pos, q, one);
        put(ex.kind, m, CLIP[ex.clip], ex.clip === 'death' ? 0 : -phase(i + 7919), ex.clip !== 'death');
        // Line-up checks: a torch-bearer extra glows at its tip at night, like a raid's.
        if (ex.kind === 'raider-torch' && torchModel && torchesOn) (torchPoints[nt++] ??= new THREE.Vector3()).copy(tip.copy(TORCH_TIP).applyQuaternion(q)).add(pos);
      });
      for (const ch of CHARS) {
        const c = crowds.get(ch);
        if (!c) continue;
        c.finish(counts[ch]);
        c.setTime(animTime);
      }
      loads.count = nl;
      torches.count = torchModel ? 0 : nt;
      torchPoints.length = nt;
      if (clips.size > 4 * state.units.length + 64) for (const id of [...clips.keys()]) if (!prev.has(id)) clips.delete(id);
      arrows.count = na;
      rams.count = nm;
      if (yaws.size > 4 * state.units.length + 64) for (const id of [...yaws.keys()]) if (!prev.has(id)) yaws.delete(id);
      for (const mesh of [loads, torches, rams, arrows]) mesh.instanceMatrix.needsUpdate = true;
      torchMat.opacity = Math.min(1, (0.6 - daylight) / 0.3);
    },
  };
}
