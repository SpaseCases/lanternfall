// The army in a real fight, without a browser: the sim runs a set piece and the game's own drawing
// code (src/render/unitView.ts, motion.ts, crowd.ts) decides every body, clip, pace and facing; only
// the picture is a software render (tools/people/soft.ts: flat ground, no buildings but the keep).
//   node tools/army-battle.ts <outDir> [--scene=line|rout|camp|torches] [--from=8] [--seconds=4] [--fps=15]
//     [--part=0/1] [--size=960x540] [--dist=20] [--yaw=0.7] [--pitch=0.35] [--fov=35] [--at=dx,dz] [--hour=10] [--seed=1] [--list]
// Frames go to 000.png …; --part=i/n draws every n-th, so several can run side by side. `--list` prints
// what everyone does over the time instead (clips by count), and warns when a clip flickers.
/// <reference types="vite/client" />
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import * as THREE from 'three';
import { ARMY_CLIPS } from '../src/data/armyClips.ts';
import type { SimState } from '../src/sim/types.ts';
import { DAY_TICKS, TICK_HZ } from '../src/sim/config.ts';
import { step } from '../src/sim/sim.ts';
import { wornCrest } from '../src/render/heraldry.ts';
import { DYES } from '../src/sim/noble.ts';
import { groundAt } from '../src/render/city/terrain.ts';
import { hex, toLin, type Soup, type V3 } from './people/mesh.ts';
import { ground, join, render } from './people/soft.ts';
import { writePng } from './png.ts';
import { band, field, keepCentre, squadOut } from './squad-check.ts';

// The game's code asks Vite where the files are, and fetches them: here they come from public/.
registerHooks({
  load(url, ctx, next) {
    const r = next(url, ctx);
    if (url.endsWith('/unitView.ts') && r.source) return { ...r, source: Buffer.from(r.source as Uint8Array).toString().replaceAll('import.meta.env.BASE_URL', "'http://local/'") };
    return r;
  },
});
Object.assign(globalThis, {
  location: { href: 'http://local/' },
  fetch: async (u: string) => {
    const f = path.join('public', new URL(u).pathname);
    if (!fs.existsSync(f)) return { ok: false, status: 404 };
    const b = fs.readFileSync(f);
    return { ok: true, status: 200, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
  },
});
const { createUnitView } = await import('../src/render/unitView.ts');

const args = process.argv.slice(2);
const opt = (k: string, d: string): string => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const out = args.find((a) => !a.startsWith('--')) ?? 'army-battle';
const name = opt('scene', 'line'), seed = +opt('seed', '1');

// ---- the set pieces ----
interface Scene { s: SimState; at: [number, number] }
const SCENES: Record<string, () => Scene> = {
  /** Spears hold a line with archers behind and swords on the wing. */
  line() {
    const s = field(seed), [x, z] = keepCentre(s), cz = z - 30;
    squadOut(s, 'pike', 10, x, cz, 0, -1); squadOut(s, 'archer', 8, x, cz + 7, 0, -1); squadOut(s, 'knight', 8, x + 11, cz + 2, 0, -1);
    band(s, 18, x + 1, cz - 34);
    return { s, at: [x + 1, cz - 2] };
  },
  /** Too few: they break and run for the keep. */
  rout() {
    const s = field(seed), [x, z] = keepCentre(s), cz = z - 34;
    squadOut(s, 'knight', 6, x, cz, 0, -1); band(s, 20, x, cz - 26);
    return { s, at: [x, cz + 4] };
  },
  /** Everyone standing about: no foe in sight. */
  camp() {
    const s = field(seed), [x, z] = keepCentre(s), cz = z - 30;
    squadOut(s, 'knight', 8, x - 5, cz, 0, -1); squadOut(s, 'archer', 6, x + 6, cz, 0, -1); squadOut(s, 'pike', 6, x, cz + 5, 0, -1);
    return { s, at: [x, cz + 1] };
  },
  /** A band walking in at night. */
  torches() { const s = field(seed), [x, z] = keepCentre(s); s.tick = Math.round(DAY_TICKS * 0.66); band(s, 16, x, z - 62).night = true; return { s, at: [x, z - 40] }; },
};
const set = (SCENES[name] ?? SCENES.line!)(), s = set.s;

// ---- the game's drawing code ----
const scene = new THREE.Scene(), view = createUnitView(scene);
await view.setKit('lowpoly' as never);
const hour = +opt('hour', '10'), day = hour > 6 && hour < 19 ? 1 : 0;
const [W, H] = opt('size', '960x540').split('x').map(Number) as [number, number], dist = +opt('dist', '20'), yaw = +opt('yaw', '0.7'), pitch = +opt('pitch', '0.35');
const [dx, dz] = opt('at', '0,0').split(',').map(Number) as [number, number];
const at: V3 = [set.at[0] + dx, 1, set.at[1] + dz];
at[1] += groundAt(at[0], at[2]);
const eye: V3 = [at[0] + Math.sin(yaw) * Math.cos(pitch) * dist, at[1] + Math.sin(pitch) * dist, at[2] + Math.cos(yaw) * Math.cos(pitch) * dist];
const eyeV = new THREE.Vector3(...eye);

/** The frame's crowds as triangles: what the shader does (crowd.ts), on the CPU. */
const half = (h: number): number => { const e = (h >> 10) & 31, m = h & 1023, g = h & 0x8000 ? -1 : 1; return e ? g * (1 + m / 1024) * 2 ** (e - 15) : g * m * 2 ** -24; };
const HALF = Float32Array.from({ length: 65536 }, (_, i) => half(i));
const crest = wornCrest(), CREST = [hex(DYES[crest.field]), hex(DYES[crest.charge])];
const unpack = (v: number): V3 => [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => toLin(c / 255)) as V3;
const FADE = 0.22, smooth = (x: number): number => x * x * (3 - 2 * x);
function people(t: number): Soup[] {
  const list: Soup[] = [];
  scene.traverse((o) => {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isInstancedMesh || !mesh.count) return;
    const g = mesh.geometry, P = g.getAttribute('position').array, N = g.getAttribute('normal').array, ix = g.index!.array, A = g.getAttribute('anim')?.array;
    const M = mesh.instanceMatrix.array;
    for (let i = 0; i < mesh.count; i++) {
      const pos = new Float32Array(ix.length * 3), nor = new Float32Array(ix.length * 3), col = new Float32Array(ix.length * 3);
      const w = M.subarray(i * 16, i * 16 + 16), vp = new Float32Array(P.length), vn = new Float32Array(P.length), vc = new Float32Array(P.length);
      const flat = !A, mat = mesh.material as THREE.MeshLambertMaterial;
      let mix: Float32Array | null = null;
      if (A) {
        const u = (mesh.userData.crowd ??= bonesOf(mesh)) as { tex: Uint16Array; bones: number; fps: number }, row = u.bones * 12;
        const F = g.getAttribute('fade')?.array, tt = Math.max(0, t - A[i * 4 + 2]!) * u.fps * Math.abs(A[i * 4 + 3]!), f = Math.floor(tt), k = F ? tt - f : 0, n = A[i * 4 + 1]!, loop = A[i * 4 + 3]! > 0, st = A[i * 4]!;
        const a = st + (loop ? f % n : Math.min(f, n - 1)), b = st + (loop ? (f + 1) % n : Math.min(f + 1, n - 1));
        mix = new Float32Array(row);
        let q = F && F[i * 2]! >= 0 ? (t - F[i * 2 + 1]!) / FADE : 1;
        q = q < 1 ? smooth(Math.max(0, q)) : 1;
        for (let j = 0; j < row; j++) mix[j] = (HALF[u.tex[a * row + j]!]! * (1 - k) + HALF[u.tex[b * row + j]!]! * k) * q + (q < 1 ? HALF[u.tex[F![i * 2]! * row + j]!]! * (1 - q) : 0);
      }
      const B = g.getAttribute('skinBone')?.array, K = g.getAttribute('skinW')?.array, C = g.getAttribute('color')?.array, S = g.getAttribute('tintSlot')?.array, T = g.getAttribute('tints')?.array;
      const tint: V3[] = [[1, 1, 1], ...[0, 1, 2, 3].map((j) => unpack(T ? T[i * 4 + j]! : 0xffffff)), ...CREST] as V3[];
      for (let v = 0; v < P.length; v += 3) {
        const j = (v / 3) * 2;
        let p = [P[v]!, P[v + 1]!, P[v + 2]!], q = [N[v]!, N[v + 1]!, N[v + 2]!];
        if (mix) {
          const a = [0, 0, 0], b = [0, 0, 0];
          for (let c = 0; c < 2; c++) {
            const wt = K![j + c]! / 255;
            if (!wt) continue;
            for (let r = 0; r < 3; r++) { const e = B![j + c]! * 12 + r * 4; a[r]! += wt * (mix[e]! * p[0]! + mix[e + 1]! * p[1]! + mix[e + 2]! * p[2]! + mix[e + 3]!); b[r]! += wt * (mix[e]! * q[0]! + mix[e + 1]! * q[1]! + mix[e + 2]! * q[2]!); }
          }
          p = a; q = b;
        }
        for (let r = 0; r < 3; r++) { vp[v + r] = w[r]! * p[0]! + w[4 + r]! * p[1]! + w[8 + r]! * p[2]! + w[12 + r]!; vn[v + r] = w[r]! * q[0]! + w[4 + r]! * q[1]! + w[8 + r]! * q[2]!; }
        const l = Math.hypot(vn[v]!, vn[v + 1]!, vn[v + 2]!) || 1, tn = tint[S?.[v / 3] ?? 0]!;
        for (let r = 0; r < 3; r++) { vn[v + r]! /= l; vc[v + r] = (C ? C[v + r]! : 1) * (flat ? [mat.color.r, mat.color.g, mat.color.b][r]! : tn[r]!); }
      }
      for (let e = 0; e < ix.length; e++) for (let r = 0; r < 3; r++) { const v = ix[e]! * 3 + r; pos[e * 3 + r] = vp[v]!; nor[e * 3 + r] = vn[v]!; col[e * 3 + r] = vc[v]!; }
      list.push({ pos, nor, col });
    }
  });
  return list;
}
/** A crowd's bone frames, out of the uniforms its material hands the shader. */
function bonesOf(mesh: THREE.InstancedMesh): { tex: Uint16Array; bones: number; fps: number } {
  const sh = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '', fragmentShader: '' };
  (mesh.material as THREE.Material).onBeforeCompile(sh as never, null as never);
  const tex = sh.uniforms.crowdBones!.value as THREE.DataTexture;
  return { tex: tex.image.data as unknown as Uint16Array, bones: tex.image.width / 3, fps: sh.uniforms.crowdFps!.value as number };
}

const R = Math.ceil(dist * 0.8) * 2, land = ground(-R, R, -R, R, 1), ox = Math.round(at[0]), oz = Math.round(at[2]);
for (let i = 0; i < land.pos.length; i += 3) { land.pos[i]! += ox; land.pos[i + 2]! += oz; land.pos[i + 1]! += groundAt(land.pos[i]!, land.pos[i + 2]!); }

// ---- run it ----
const fps = +opt('fps', '15'), N = Math.round(+opt('seconds', '4') * fps), [part, parts] = opt('part', '0/1').split('/').map(Number) as [number, number], listing = args.includes('--list');
let now = 0;
const tick = (): void => { view.beforeStep(s); step(s); now += 1 / TICK_HZ; view.update(s, 1, day, now, eyeV); };
const from = +opt('from', '8');
while (now < from - 1e-9) tick();
if (!listing) fs.mkdirSync(out, { recursive: true });
const seen = new Map<string, number>(), swaps = new Map<number, { clip: number; at: number; quick: number }>();
for (let f = 0; f < N; f++) {
  while (now < from + f / fps - 1e-9) {
    tick();
    for (const u of s.units) {
      const b = view.motion.body(u.id);
      if (!b || u.kind === 'villager' || u.kind === 'ram') continue;
      const id = `${u.kind} ${ARMY_CLIPS[b.clip]}`;
      seen.set(id, (seen.get(id) ?? 0) + 1);
      const w = swaps.get(u.id);
      if (!w) swaps.set(u.id, { clip: b.clip, at: now, quick: 0 });
      else if (w.clip !== b.clip) { if (now - w.at < 0.25) { w.quick++; const h = `  quick: ${u.kind} ${ARMY_CLIPS[w.clip]} > ${ARMY_CLIPS[b.clip]}`; seen.set(h, (seen.get(h) ?? 0) + TICK_HZ); } w.clip = b.clip; w.at = now; }
    }
  }
  if (listing || f % parts !== part) continue;
  const p = people(now), all = join([land, ...p]);
  const im = render(all, { w: W, h: H, cam: { eye, at, fov: +opt('fov', '35') }, hour, ss: 2 }, all);
  writePng(path.join(out, `${String(f).padStart(3, '0')}.png`), im.w, im.h, im.px);
}
if (listing) {
  for (const [k, n] of [...seen].sort()) console.log(`${k.padEnd(22)} ${(n / TICK_HZ).toFixed(1)} s`);
  const q = [...swaps.values()].reduce((a, w) => a + w.quick, 0);
  console.log(`${s.units.filter((u) => u.kind === 'raider').length} raiders and ${s.units.filter((u) => u.kind === 'soldier').length} soldiers left; clips held under 0.25 s: ${q}`);
}
