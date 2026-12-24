// Buildings pass, round 2: a short clip of the moving town without a browser. Software-drawn
// frames of a few hand-laid yards, moved by the same sums the shaders use (`wave`, `puffAt`), so
// flags, smoke, fires, working parts and lit windows can be checked by eye. Not the game's look
// (flat light, no haze) and no measure of its speed.
//   node tools/town-clip.ts <outDir> [--shot=work,homes,seat,dusk,winter,field] [--fps=15] [--size=960x540] [--part=1/4] [--only=frame] [--wind=0..1]
// Writes <shot>-0000.png …; put them together with ffmpeg.
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { MODELS, type ModelName } from '../src/render/city/buildings.ts';
import { puffsOf } from '../src/render/city/buildingFx.ts';
import { cropLook, patchesOf, cropModels, standsOf, type CropModel } from '../src/render/city/crops.ts';
import { billow, clothSwing, flagAt, FX_LIFE, puffAt, wave, WINTER_SMOKE } from '../src/render/city/moving.ts';
import { paneShare } from '../src/render/city/townMaterial.ts';
import { MODELS as PROPS } from '../src/render/city/townProps.ts';
import { modelGeometry } from '../src/render/hidden.ts';
import { MW_FLAG, MW_HUNG } from '../src/render/props.ts';
import { writePng } from './weapon-preview.ts';

type Spot = [model: ModelName | `prop:${keyof typeof PROPS}`, x: number, z: number, ry?: number];
interface Shot { seconds: number; hour: number; day: number; from: [number, number, number]; to: [number, number, number]; at: [number, number, number]; fov: number; spots: Spot[]; /** Snow on the ground and roofs, and the thicker smoke of winter. */ winter?: boolean; /** The clip runs through a year of a field in the middle. */ year?: boolean }

const SHOTS: Record<string, Shot> = {
  work: {
    seconds: 5, hour: 11, day: 1, from: [2, 4.2, 13.5], to: [-1.5, 4, 13], at: [0, 2.5, 0], fov: 40,
    spots: [['smithy', -5.2, 0, 0.25], ['smelter', 0, -0.8, 0], ['woodcutter', 5.4, 0, -0.25], ['storehouse', -2.7, -8, 0.1], ['forester', 3.2, -8, 0], ['houseA', 9.4, -8, -0.2]],
  },
  homes: {
    seconds: 5, hour: 18, day: 1, from: [-2, 5.5, 16], to: [1.5, 5, 16], at: [0, 2.9, -0.5], fov: 39,
    spots: [['houseA', -7.2, 0, 0.2], ['houseB', -2.4, -0.6, 0], ['houseC', 2.6, -0.6, 0], ['houseD', 7.4, 0, -0.2], ['prop:laundry', 0.2, 2.2, 0.3], ['prop:garden', -4.8, 2.6, 0], ['prop:well', 5.2, 3.4, 0], ['houseA', 0.4, -8, 0], ['houseD', -6, -8, 0.1], ['houseB', 6.4, -8, -0.1]],
  },
  seat: {
    seconds: 5, hour: 18, day: 1, from: [3, 9, 27], to: [9, 9, 25.5], at: [0.6, 6.6, 0], fov: 42,
    spots: [['keep', 0, 0, 0], ['seatHall', -9.5, 3, 0.3], ['seatCamp', 10.5, -0.5, 0.1], ['seatManor', -11, -8, 0.2]],
  },
  winter: {
    seconds: 5, hour: 11, day: 0.92, winter: true, from: [-2.5, 6, 18], to: [2.5, 5.6, 18], at: [0, 3.6, -1], fov: 41,
    spots: [['houseA', -8.6, 0.6, 0.25], ['houseB', -3.9, -0.6, 0.05], ['tavern', 2.4, -0.6, 0], ['houseC', 8.6, 0.4, -0.25], ['houseD', -8.2, -10, 0.1], ['church', -0.4, -10.2, 0], ['houseC', 7.6, -9.6, -0.1]],
  },
  field: {
    seconds: 14, hour: 11, day: 1, year: true, from: [-4.2, 4.6, 9.2], to: [-2.6, 4.4, 9.6], at: [0, 0.5, 0.2], fov: 36,
    spots: [['farm', -5.6, -1, 0.3], ['houseA', -8, -7, 0.2], ['houseC', 5.5, -9, -0.1]],
  },
  dusk: {
    seconds: 5, hour: 19.5, day: 0.06, from: [1.5, 5.5, 16.5], to: [-1.5, 5, 16], at: [0, 2.8, -0.5], fov: 39,
    spots: [['houseB', -7.2, 0, 0.2], ['houseC', -2.4, -0.6, 0], ['smithy', 2.8, -0.4, -0.05], ['houseA', 7.6, 0, -0.2], ['prop:laundry', -4.6, 2.4, 0.2], ['prop:garden', 5.4, 2.8, 0], ['houseD', 0.4, -8, 0], ['houseA', -6, -8, 0.1], ['houseC', 6.4, -8, -0.1]],
  },
};

const arg = (k: string, d: string): string => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const out = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'clip';
fs.mkdirSync(out, { recursive: true });
const FPS = Number(arg('fps', '15'));
const [W, H] = arg('size', '960x540').split('x').map((n) => Number(n) * 2) as [number, number];
const [part, parts] = arg('part', '1/1').split('/').map(Number) as [number, number];
const only = arg('only', '');
/** How hard it blows: 0 a calm day, 1 a storm. */
const WIND = Number(arg('wind', '0'));
const SUN = new THREE.Vector3(-0.45, 0.72, 0.53).normalize();
const PUFFS = 10;

/** Where the year stands `e` of the way through a field's clip: spring and summer to 0.56, the harvest to 0.8, then stubble, then winter. */
function fieldYear(e: number): { season: string; look: ReturnType<typeof cropLook> } {
  if (e < 0.56) {
    const t = e / 0.56;
    return { season: t < 0.5 ? 'spring' : 'summer', look: cropLook(Math.min(160, 168 * t), 0, t < 0.5 ? 'spring' : 'summer', t, 160, 36) };
  }
  if (e < 0.87) return { season: 'autumn', look: cropLook(Math.max(0, 160 * (1 - (e - 0.6) / 0.2)), 160, 'autumn', 1, 160, 36) };
  return { season: 'winter', look: cropLook(0, 0, 'winter', 1, 160, 36) };
}
/** Grass by season, linear (terrain.ts's colours, a little deeper under this flat light). */
const GRASS: Record<string, [number, number, number]> = { spring: [0.115, 0.2, 0.06], summer: [0.16, 0.205, 0.062], autumn: [0.25, 0.2, 0.075], winter: [0.66, 0.7, 0.74] };

interface Lamp { x: number; y: number; z: number; r: number }
interface Mesh { pos: Float32Array; col: Float32Array; mv: Float32Array | null; mw: Float32Array | null; m: THREE.Matrix4; tint?: readonly [number, number, number] }

/** One frame's buffers: linear colour and 1/distance. */
const col = new Float32Array(W * H * 3);
const dep = new Float32Array(W * H);

for (const name of arg('shot', Object.keys(SHOTS).join(',')).split(',')) {
  const s = SHOTS[name];
  if (!s) throw new Error(`no such shot: ${name} (${Object.keys(SHOTS).join(', ')})`);
  const meshes: Mesh[] = [];
  const lamps: Lamp[] = [];
  const fx: { k: 'smoke' | 'fire' | 'sparks'; x: number; y: number; z: number; size: number; dark: boolean }[] = [];
  for (const [id, x, z, ry = 0] of s.spots) {
    const def = id.startsWith('prop:') ? { parts: PROPS[id.slice(5) as keyof typeof PROPS]() } : MODELS[id as ModelName];
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z);
    meshes.push({ ...arrays(def.parts), m });
    const v = new THREE.Vector3();
    if (s.day < 0.5 && 'lights' in def) for (const l of def.lights ?? []) (v.set(...l).applyMatrix4(m), lamps.push({ x: v.x, y: v.y, z: v.z, r: 6 }));
    if ('fx' in def) for (const f of def.fx ?? []) (v.set(...f.p).applyMatrix4(m), fx.push({ k: f.k, x: v.x, y: v.y, z: v.z, size: f.size ?? 1, dark: !!f.dark }));
  }
  if (s.day < 0.5) for (const f of fx) if (f.k === 'fire') lamps.push({ x: f.x, y: f.y + 0.3, z: f.z, r: 6 });
  const frames = Math.round(s.seconds * FPS);
  const still = meshes.length;
  const crop = s.year ? new Map((Object.keys(cropModels) as CropModel[]).map((k) => [k, arrays(MODELS[k].parts)])) : null;
  for (let fr = part - 1; fr < frames; fr += parts) {
    if (only !== '' && fr !== Number(only)) continue;
    const t = 20 + fr / FPS;
    const e = fr / Math.max(1, frames - 1);
    // The field as it stands in this frame of its year, beside its farmhouse.
    const year = s.year ? fieldYear(e) : null;
    meshes.length = still;
    if (year) for (const q of standsOf(year.look, 1, patchesOf(3, 3).map((q) => ({ x: q.x - 3, z: q.z - 3 })))) meshes.push({ ...crop!.get(q.k)!, m: new THREE.Matrix4().makeScale(1, q.h, 1).setPosition(q.x, 0, q.z), tint: q.c });
    if (year) for (let i = 0; i < 9; i++) meshes.push({ ...crop!.get('fieldSoil')!, m: new THREE.Matrix4().setPosition((i % 3) * 2 - 2, 0, Math.floor(i / 3) * 2 - 2) });
    const snow = s.winter || year?.season === 'winter';
    const grass = GRASS[snow ? 'winter' : (year?.season ?? 'spring')]!;
    const at = new THREE.Vector3(...s.at);
    const eye = new THREE.Vector3(...s.from).lerp(new THREE.Vector3(...s.to), e);
    const view = new THREE.Matrix4().lookAt(eye, at, new THREE.Vector3(0, 1, 0)).setPosition(eye).invert();
    const f = 1 / Math.tan((s.fov * Math.PI) / 360);
    const asp = W / H;
    const vm = view.elements;
    const night = 1 - s.day;
    // Sky, and the ground by its own distance.
    const inv = view.clone().invert().elements;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const cx = ((x + 0.5) / W * 2 - 1) * asp / f;
      const cy = (1 - (y + 0.5) / H * 2) / f;
      const dx = inv[0]! * cx + inv[4]! * cy - inv[8]!;
      const dy = inv[1]! * cx + inv[5]! * cy - inv[9]!;
      const dz = inv[2]! * cx + inv[6]! * cy - inv[10]!;
      const i = y * W + x;
      let r: number, g: number, b: number;
      if (dy < -1e-4 && -eye.y / dy < 90) {
        const d = -eye.y / dy;
        const gx = eye.x + dx * d;
        const gz = eye.z + dz * d;
        const n = 0.93 + 0.07 * Math.sin(gx * 1.7 + Math.sin(gz * 2.3)) * Math.sin(gz * 1.3 + Math.sin(gx));
        [r, g, b] = lit(grass[0] * n, grass[1] * n, grass[2] * n, 0, 1, 0, gx, 0, gz);
        dep[i] = 1 / d;
      } else {
        const k = y / H;
        r = 0.42 + 0.25 * k; g = 0.55 + 0.2 * k; b = 0.72 + 0.1 * k;
        r = r * s.day + 0.02 * night; g = g * s.day + 0.03 * night; b = b * s.day + 0.065 * night;
        dep[i] = 0;
      }
      col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b;
    }
    // Every building: its corners moved as the vertex shader moves them.
    const P = new Float32Array(9);
    const V = new Float32Array(9);
    const world: { P: Float32Array; c: [number, number, number]; pane: number; n: [number, number, number] }[] = [];
    for (const mesh of meshes) {
      const me = mesh.m.elements;
      const ix = me[12]!;
      const iz = me[14]!;
      const n = mesh.pos.length / 9;
      for (let k = 0; k < n; k++) {
        let pane = 0;
        for (let j = 0; j < 3; j++) {
          const a = k * 3 + j;
          let x = mesh.pos[a * 3]!, y = mesh.pos[a * 3 + 1]!, z = mesh.pos[a * 3 + 2]!;
          if (mesh.mv && mesh.mw && mesh.mw[a * 2 + 1]! < 0) {
            // 9b: a mill's sails, turning.
            const [dx, dy] = [mesh.mv[a * 4]!, mesh.mv[a * 4 + 1]!];
            x += dx * (Math.cos(t * 0.9) - 1) - dy * Math.sin(t * 0.9);
            y += dy * (Math.cos(t * 0.9) - 1) + dx * Math.sin(t * 0.9);
          } else if (mesh.mv && mesh.mw && mesh.mw[a * 2 + 1]! === MW_FLAG) {
            const [nx, nz, len] = [mesh.mv[a * 4]!, mesh.mv[a * 4 + 2]!, mesh.mv[a * 4 + 3]!], far = Math.hypot(nx, nz);
            if (far > 0) {
              const o = flagAt(far, Math.abs(len), y, t * (2.4 + 7 * WIND) + ix * 0.23 + iz * 0.19, WIND), k = Math.sign(len);
              x += (nz * k * o[0] + nx * o[2]) / far; y += o[1]; z += (-nx * k * o[0] + nz * o[2]) / far;
            }
          } else if (mesh.mv && mesh.mw) {
            const sp = mesh.mw[a * 2]!;
            const no = mesh.mw[a * 2 + 1]!, late = mesh.mv[a * 4 + 3]! + ix * 0.23 + iz * 0.19;
            const w = no === MW_HUNG ? clothSwing(t * (1 + 1.9 * WIND) * sp + late, WIND) : wave(t * Math.abs(sp) + late, sp < 0);
            x += mesh.mv[a * 4]! * w; y += mesh.mv[a * 4 + 1]! * w; z += mesh.mv[a * 4 + 2]! * w;
            const fract = (q: number): number => q - Math.floor(q);
            if (no > 0 && no < 1.5 && fract(no * 7.31 + fract(ix * 0.137 + iz * 0.071)) < paneShare(s.hour)) pane = Math.min(1, Math.max(0, (0.62 - s.day) / 0.3));
          }
          P[j * 3] = me[0]! * x + me[4]! * y + me[8]! * z + ix;
          P[j * 3 + 1] = me[1]! * x + me[5]! * y + me[9]! * z + me[13]!;
          P[j * 3 + 2] = me[2]! * x + me[6]! * y + me[10]! * z + iz;
        }
        const ux = P[3]! - P[0]!, uy = P[4]! - P[1]!, uz = P[5]! - P[2]!, wx = P[6]! - P[0]!, wy = P[7]! - P[1]!, wz = P[8]! - P[2]!;
        let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
        const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l; ny /= l; nz /= l;
        const c: [number, number, number] = [mesh.col[k * 9]! * (mesh.tint?.[0] ?? 1), mesh.col[k * 9 + 1]! * (mesh.tint?.[1] ?? 1), mesh.col[k * 9 + 2]! * (mesh.tint?.[2] ?? 1)];
        world.push({ P: P.slice(), c, pane, n: [nx, ny, nz] });
      }
    }
    // Shadows laid flat on the ground first (sun side only), then the buildings over them.
    if (s.day > 0.5) for (const w of world) {
      if (w.n[0] * SUN.x + w.n[1] * SUN.y + w.n[2] * SUN.z <= 0) continue;
      for (let j = 0; j < 3; j++) {
        const y = Math.max(0, w.P[j * 3 + 1]!);
        const x = w.P[j * 3]! - (SUN.x / SUN.y) * y;
        const z = w.P[j * 3 + 2]! - (SUN.z / SUN.y) * y;
        V[j * 3] = vm[0]! * x + vm[4]! * 0.015 + vm[8]! * z + vm[12]!;
        V[j * 3 + 1] = vm[1]! * x + vm[5]! * 0.015 + vm[9]! * z + vm[13]!;
        V[j * 3 + 2] = vm[2]! * x + vm[6]! * 0.015 + vm[10]! * z + vm[14]!;
      }
      tri(V, ...(grass.map((v) => v * 0.42) as [number, number, number]), f, asp);
    }
    for (const w of world) {
      const mx = (w.P[0]! + w.P[3]! + w.P[6]!) / 3, my = (w.P[1]! + w.P[4]! + w.P[7]!) / 3, mz = (w.P[2]! + w.P[5]! + w.P[8]!) / 3;
      if ((eye.x - mx) * w.n[0] + (eye.y - my) * w.n[1] + (eye.z - mz) * w.n[2] <= 0) continue;
      const [r, g, b] = lit(...w.c, ...w.n, mx, my, mz);
      for (let j = 0; j < 3; j++) {
        const x = w.P[j * 3]!, y = w.P[j * 3 + 1]!, z = w.P[j * 3 + 2]!;
        V[j * 3] = vm[0]! * x + vm[4]! * y + vm[8]! * z + vm[12]!;
        V[j * 3 + 1] = vm[1]! * x + vm[5]! * y + vm[9]! * z + vm[13]!;
        V[j * 3 + 2] = vm[2]! * x + vm[6]! * y + vm[10]! * z + vm[14]!;
      }
      tri(V, r + w.pane * 1.15, g + w.pane * 0.575, b + w.pane * 0.18, f, asp);
    }
    // Smoke, fire and sparks, far ones first; then the lamps' glow.
    const puffs: { d: number; sx: number; sy: number; r: number; a: number; age: number; k: string; seed: number; dark: boolean }[] = [];
    const put = (x: number, y: number, z: number, r: number, rest: { a: number; age: number; k: string; seed: number; dark: boolean }): void => {
      const cz = -(vm[2]! * x + vm[6]! * y + vm[10]! * z + vm[14]!);
      if (cz < 0.5) return;
      puffs.push({ d: cz, sx: ((vm[0]! * x + vm[4]! * y + vm[8]! * z + vm[12]!) * f / asp / cz + 1) * 0.5 * W, sy: (1 - ((vm[1]! * x + vm[5]! * y + vm[9]! * z + vm[13]!) * f) / cz) * 0.5 * H, r: (r * f * H) / 2 / cz, ...rest });
    };
    for (const [k, q] of fx.entries()) {
      const n = puffsOf(q.k, PUFFS);
      for (let j = 0; j < n; j++) {
        const seed = (j * 0.618034 + k * 0.377) % 1;
        const raw = t / FX_LIFE[q.k] + (j / n) * (q.k === 'sparks' ? 0.22 : 1) + q.x * 0.37 + q.z * 0.53;
        const age = raw - Math.floor(raw);
        const p = puffAt(q.k, age, seed, q.size);
        const on = snow && q.k === 'smoke' ? WINTER_SMOKE : 1;
        put(q.x + p.x, q.y + p.y, q.z + p.z, p.r * (q.k === 'smoke' ? billow(on) : 1), { a: Math.min(0.94 / 0.78, p.a * on), age, k: q.k, seed, dark: q.dark });
      }
    }
    puffs.sort((a, b) => b.d - a.d);
    for (const l of lamps) put(l.x, l.y, l.z, 0.75, { a: 0.5, age: 0, k: 'glow', seed: 0, dark: false });
    for (const p of puffs) {
      const day = [0.035 + 0.585 * s.day, 0.045 + 0.565 * s.day, 0.07 + 0.53 * s.day];
      for (let y = Math.max(0, Math.floor(p.sy - p.r)); y <= Math.min(H - 1, p.sy + p.r); y++) for (let x = Math.max(0, Math.floor(p.sx - p.r)); x <= Math.min(W - 1, p.sx + p.r); x++) {
        const i = y * W + x;
        if (dep[i]! > 1 / p.d) continue;
        const qx = (x + 0.5 - p.sx) / p.r, qy = (y + 0.5 - p.sy) / p.r;
        const w = Math.atan2(qy, qx) + (p.k === 'smoke' ? p.seed * 6.28 + p.age * (p.seed - 0.5) * 2 : 0);
        const d = Math.hypot(qx, qy) * (p.k === 'glow' ? 1 : 1 + 0.09 * Math.sin(w * 3 + p.seed * 20) + 0.06 * Math.sin(w * 5 + p.seed * 41));
        const sm = (lo: number): number => { const u = Math.min(1, Math.max(0, (1 - d) / (1 - lo))); return u * u * (3 - 2 * u); };
        let a: number, c: number[], cover = 0.15;
        if (p.k === 'smoke') {
          a = sm(0.35) * p.a * 0.78;
          const g = (1 - (p.dark ? 0.64 * (1 - 0.5 * p.age) : 0)) * (0.86 + 0.2 * p.seed);
          c = day.map((v) => v * g);
          cover = 1;
        } else if (p.k === 'fire') (a = sm(0.2) * p.a), (c = [2.2 - 0.7 * p.age, 1.05 - 0.83 * p.age, 0.28 - 0.24 * p.age]);
        else if (p.k === 'sparks') (a = sm(0.2) * p.a), (c = [3.2, 1.7, 0.55]);
        else (a = sm(0) ** 2 * p.a), (c = [1, 0.5, 0.16]);
        for (let j = 0; j < 3; j++) col[i * 3 + j] = col[i * 3 + j]! * (1 - a * cover) + c[j]! * a;
      }
    }
    // Linear to screen, two by two.
    const px = new Uint8Array((W / 2) * (H / 2) * 3);
    for (let y = 0; y < H / 2; y++) for (let x = 0; x < W / 2; x++) for (let j = 0; j < 3; j++) {
      let v = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) v += Math.min(1, col[((y * 2 + dy) * W + x * 2 + dx) * 3 + j]!);
      v /= 4;
      px[(y * (W / 2) + x) * 3 + j] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
    }
    writePng(path.join(out, `${name}-${String(fr).padStart(4, '0')}.png`), W / 2, H / 2, px);
  }

  /** A face's colour under the sun or the moon, and the lamps near it. */
  function lit(r: number, g: number, b: number, nx: number, ny: number, nz: number, x: number, y: number, z: number): [number, number, number] {
    const sun = Math.max(0, nx * SUN.x + ny * SUN.y + nz * SUN.z);
    const sky = 0.42 + 0.1 * ny;
    let lr = s!.day * (sky + 0.95 * sun) + (1 - s!.day) * (0.1 + 0.1 * sun);
    let lg = s!.day * (sky * 1.03 + 0.88 * sun) + (1 - s!.day) * (0.13 + 0.13 * sun);
    let lb = s!.day * (sky * 1.1 + 0.74 * sun) + (1 - s!.day) * (0.22 + 0.2 * sun);
    for (const l of lamps) {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z;
      const d = Math.hypot(dx, dy, dz);
      if (d > l.r) continue;
      const k = ((1 - d / l.r) ** 2 * (0.25 + 0.75 * Math.max(0, (dx * nx + dy * ny + dz * nz) / (d || 1)))) / (0.4 + d * 0.5);
      lr += 1.3 * k; lg += 0.7 * k; lb += 0.28 * k;
    }
    return [r * lr, g * lg, b * lb];
  }
}

/** A model's triangles as plain arrays. */
function arrays(parts: Parameters<typeof modelGeometry>[0]): Omit<Mesh, 'm'> {
  const g = modelGeometry(parts, 'smooth');
  const arr = (k: string): Float32Array | null => (g.getAttribute(k) ? new Float32Array(Array.from({ length: g.getAttribute(k).count * g.getAttribute(k).itemSize }, (_, i) => g.getAttribute(k).array[i]!)) : null);
  return { pos: arr('position')!, col: arr('color')!, mv: arr('mv'), mw: arr('mw') };
}

/** One flat-coloured triangle, corners in camera space (anything behind the lens is dropped whole). */
function tri(v: Float32Array, r: number, g: number, b: number, f: number, asp: number): void {
  if (v[2]! > -0.3 || v[5]! > -0.3 || v[8]! > -0.3) return;
  const X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0];
  for (let j = 0; j < 3; j++) {
    const w = 1 / -v[j * 3 + 2]!;
    Z[j] = w;
    X[j] = ((v[j * 3]! * f * w) / asp + 1) * 0.5 * W;
    Y[j] = (1 - v[j * 3 + 1]! * f * w) * 0.5 * H;
  }
  const area = (X[1]! - X[0]!) * (Y[2]! - Y[0]!) - (X[2]! - X[0]!) * (Y[1]! - Y[0]!);
  if (Math.abs(area) < 1e-9) return;
  const x0 = Math.max(0, Math.floor(Math.min(X[0]!, X[1]!, X[2]!))), x1 = Math.min(W - 1, Math.ceil(Math.max(X[0]!, X[1]!, X[2]!)));
  const y0 = Math.max(0, Math.floor(Math.min(Y[0]!, Y[1]!, Y[2]!))), y1 = Math.min(H - 1, Math.ceil(Math.max(Y[0]!, Y[1]!, Y[2]!)));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const w0 = ((X[1]! - x - 0.5) * (Y[2]! - y - 0.5) - (X[2]! - x - 0.5) * (Y[1]! - y - 0.5)) / area;
    const w1 = ((X[2]! - x - 0.5) * (Y[0]! - y - 0.5) - (X[0]! - x - 0.5) * (Y[2]! - y - 0.5)) / area;
    if (w0 < 0 || w1 < 0 || w0 + w1 > 1) continue;
    const z = w0 * Z[0]! + w1 * Z[1]! + (1 - w0 - w1) * Z[2]!;
    const i = y * W + x;
    if (z <= dep[i]!) continue;
    dep[i] = z;
    col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b;
  }
}
