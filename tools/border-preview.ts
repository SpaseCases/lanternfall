// 7e: software views (no browser) of a town's valley and what lies past its rim: the land the game
// draws (terrainHeight with the seed's valley in use, so the sim's heights inside and the render's
// hills past the edge), ray-cast as a height field with haze. Not the game's renderer: no trees,
// buildings, textures or the pixel pass. For judging the border mountains and the skyline.
//   border-<seed>.png   from the keep at eye level looking north, east, south, west; the same from 60 m
//                       up (the overhead camera); and a map ±1.4 km round the valley (the valley's edge in red)
//
//   hills (--hills): instead, from 170 m out on each side, 6 m up, looking along the valley's side
//
//   creek (--creek): the seed's longest creek from 30 m off its side, 7 m up, and from 40 m above
//   --season=summer|winter|spring|autumn colours the land for that season (snow line and grass)
//
//   --mark-end paints magenta wherever a view would run past the land the game draws
//   pass (--pass): each mountain pass from 80 m inside at 3 m up, and from 200 m inside at 50 m up
//   node tools/border-preview.ts [seeds=1,2,3] [outDir=milestones/7e-shots] [--tag=name] [--hills] [--creek] [--pass] [--season=]

import fs from 'node:fs';
import path from 'node:path';
import { GRID, TILE } from '../src/sim/config.ts';
import { useValley, edgeDistance, ringPasses, TERRAIN_REACH } from '../src/sim/land.ts';
import { valleyFor } from '../src/sim/valley.ts';
import { CREEK, WATER } from '../src/sim/landgen.ts';
import { terrainColour, terrainHeight } from '../src/render/city/terrain.ts';
import { writePng } from './weapon-preview.ts';

const SPAN = GRID * TILE;
type RGB = [number, number, number];
const hex = (c: number): RGB => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
const lerp = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const SKY_Z = hex(0x5d86b4);
const SKY_H = hex(0xc4ccce);
const SUN = [0.25, 0.62, 0.74];
const HAZE = 0.0011;
const WATER_C = hex(0x3f6f8f);

let flags: Uint8Array | null = null;
const MARK_END = process.argv.includes('--mark-end');
const SEASON = (process.argv.find((a) => a.startsWith('--season='))?.slice(9) ?? 'summer') as 'spring' | 'summer' | 'autumn' | 'winter';
function colourAt(x: number, z: number, h: number): RGB {
  const nx = terrainHeight(x + 1, z) - terrainHeight(x - 1, z);
  const nz = terrainHeight(x, z + 1) - terrainHeight(x, z - 1);
  const l = Math.hypot(nx, 2, nz);
  const slope = 1 - 2 / l;
  let c: RGB = [0, 0, 0];
  terrainColour(x, z, h, slope, SEASON, c);
  if (flags && edgeDistance(x, z) === 0) {
    const t = Math.floor(z / TILE) * GRID + Math.floor(x / TILE);
    if (flags[t]! & (WATER | CREEK)) c = WATER_C;
  }
  const dot = Math.max(0, (-nx * SUN[0]! + 2 * SUN[1]! - nz * SUN[2]!) / l);
  const k = 0.45 + 0.75 * dot;
  return [c[0] * k, c[1] * k, c[2] * k];
}

const toByte = (c: RGB): number[] => c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255));

/** A camera view from (cx, cz), camUp m above the ground there, facing `yaw` (0 north, clockwise), `fov` wide, tilted down `tilt` (rad). */
function view(cx: number, cz: number, camUp: number, yaw: number, fov: number, tilt = 0, W = 720, H = 360): Uint8Array {
  const img = new Uint8Array(W * H * 3);
  const camY = terrainHeight(cx, cz) + camUp;
  const focal = W / 2 / Math.tan(fov / 2);
  const horizon = H * 0.5 - Math.tan(tilt) * focal;
  for (let y = 0; y < H; y++) {
    const up = Math.max(0, Math.min(1, (horizon - y) / (H * 0.7)));
    const c = toByte(lerp(SKY_H, SKY_Z, Math.pow(up, 0.6)));
    for (let x = 0; x < W; x++) img.set(c, (y * W + x) * 3);
  }
  for (let col = 0; col < W; col++) {
    const off = Math.atan((col - W / 2) / focal);
    const a = yaw + off;
    const corr = Math.cos(off);
    const dx = Math.sin(a);
    const dz = -Math.cos(a);
    let ybuf = H;
    for (let t = 2; t < 3000 && ybuf > 0; t += 0.5 + t * 0.006) {
      const x = cx + dx * t;
      const z = cz + dz * t;
      // 7e: the game draws no land past TERRAIN_REACH; with --mark-end that shows magenta.
      if (Math.max(-x, x - SPAN, -z, z - SPAN) > TERRAIN_REACH) {
        if (MARK_END) for (let y = 0; y < ybuf; y++) if (y > horizon - 4) img.set([255, 0, 255], (y * W + col) * 3);
        break;
      }
      const h = terrainHeight(x, z);
      const sy = Math.floor(horizon + ((camY - h) / (t * corr)) * focal);
      if (sy >= ybuf) continue;
      const fog = 1 - Math.exp(-((HAZE * t) ** 2));
      const px = toByte(lerp(colourAt(x, z, h), SKY_H, fog));
      for (let y = Math.max(0, sy); y < ybuf; y++) img.set(px, (y * W + col) * 3);
      ybuf = Math.max(0, sy);
    }
  }
  return img;
}

function map(S = 560, R = 1400): Uint8Array {
  const img = new Uint8Array(S * S * 3);
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const x = SPAN / 2 - R + (i / S) * 2 * R;
      const z = SPAN / 2 - R + (j / S) * 2 * R;
      const h = terrainHeight(x, z);
      let c = colourAt(x, z, h);
      // 7e: past TERRAIN_REACH the game draws no land: shown dark.
      const ed = Math.max(-x, x - SPAN, -z, z - SPAN);
      if (ed > TERRAIN_REACH) c = [c[0] * 0.25, c[1] * 0.25, c[2] * 0.25];
      // Height bands as faint contour lines every 20 m.
      if (Math.abs(((h % 20) + 20) % 20) < 0.9) c = [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8];
      img.set(toByte(c), (j * S + i) * 3);
    }
  // The valley's edge in red.
  for (let k = 0; k < S; k++)
    for (const [i, j] of [[Math.round(((R - SPAN / 2) / (2 * R)) * S), k], [Math.round(((R + SPAN / 2) / (2 * R)) * S), k], [k, Math.round(((R - SPAN / 2) / (2 * R)) * S)], [k, Math.round(((R + SPAN / 2) / (2 * R)) * S)]] as const) {
      const ii = Math.min(S - 1, Math.max(0, i));
      const jj = Math.min(S - 1, Math.max(0, j));
      const kx = (R - SPAN / 2) / (2 * R) * S;
      const inside = k >= kx && k <= S - kx;
      if (inside) img.set([200, 40, 40], (jj * S + ii) * 3);
    }
  return img;
}

/** Stack images (each w×h) into one with dark gutters; narrower ones are centred. */
function stack(parts: { w: number; h: number; px: Uint8Array }[]): { w: number; h: number; px: Uint8Array } {
  const g = 6;
  const w = Math.max(...parts.map((p) => p.w)) + g * 2;
  const h = parts.reduce((a, p) => a + p.h + g, g);
  const px = new Uint8Array(w * h * 3).fill(24);
  let y0 = g;
  for (const p of parts) {
    const x0 = Math.floor((w - p.w) / 2);
    for (let y = 0; y < p.h; y++) px.set(p.px.subarray(y * p.w * 3, (y + 1) * p.w * 3), ((y0 + y) * w + x0) * 3);
    y0 += p.h + g;
  }
  return { w, h, px };
}

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const seeds = (args[0] ?? '1,2,3').split(',').map(Number);
const out = args[1] ?? 'milestones/7e-shots';
const tag = process.argv.find((a) => a.startsWith('--tag='))?.slice(6) ?? '';
fs.mkdirSync(out, { recursive: true });
for (const seed of seeds) {
  const v = valleyFor(seed);
  useValley(v);
  flags = v.flags;
  const c = SPAN / 2;
  // Eye level at the keep, looking four ways; then from the overhead camera's height (60 m)
  // over the keep, the same four ways; then the map.
  const eye = [0, 1, 2, 3].map((q) => ({ w: 720, h: 300, px: view(c, c, 1.7, (q * Math.PI) / 2, 1.2, 0, 720, 300) }));
  const high = [0, 1, 2, 3].map((q) => {
    const a = (q * Math.PI) / 2;
    return { w: 720, h: 300, px: view(c, c, 60, a, 1.2, 0.12, 720, 300) };
  });
  const row = (ps: { w: number; h: number; px: Uint8Array }[]) => {
    const w = ps.reduce((a, p) => a + p.w + 6, -6);
    const h = ps[0]!.h;
    const px = new Uint8Array(w * h * 3).fill(24);
    let x0 = 0;
    for (const p of ps) {
      for (let y = 0; y < h; y++) px.set(p.px.subarray(y * p.w * 3, (y + 1) * p.w * 3), (y * w + x0) * 3);
      x0 += p.w + 6;
    }
    return { w, h, px };
  };
  // 7e: out in the hills: from 170 m out on each side, 6 m up, looking along the valley side.
  const hills = [0, 1, 2, 3].map((q) => {
    const a = (q * Math.PI) / 2;
    return { w: 720, h: 300, px: view(c + Math.sin(a) * 170, c - Math.cos(a) * 170, 6, a + Math.PI / 2, 1.1, 0.06, 720, 300) };
  });
  // 7e: a creek close up: from 30 m off its middle, 7 m up, looking at it; then from 40 m above.
  const creekShots = () => {
    const path = v.creeks.reduce((a, b) => (b.length > a.length ? b : a));
    const t = path[Math.floor(path.length / 2)]!;
    const x = ((t % GRID) + 0.5) * TILE;
    const z = (Math.floor(t / GRID) + 0.5) * TILE;
    const u = path[Math.floor(path.length / 2) + 3]!;
    const along = Math.atan2(((u % GRID) - (t % GRID)), -(Math.floor(u / GRID) - Math.floor(t / GRID)));
    const side = along + Math.PI / 2;
    const near = view(x - Math.sin(side) * 30, z + Math.cos(side) * 30, 7, side, 1.1, 0.22, 720, 360);
    const up = view(x - Math.sin(along) * 70, z + Math.cos(along) * 70, 40, along, 1.1, 0.5, 720, 360);
    return [row([{ w: 720, h: 360, px: near }, { w: 720, h: 360, px: up }])];
  };
  // 7e: each mountain pass: from 80 m inside the valley at 3 m up, looking straight up it; then
  // from 200 m inside at 50 m up, the overhead camera's kind of view.
  const passShots = () =>
    ringPasses(v).map((p) => {
      const yaw = Math.atan2(p.nx, -p.nz);
      const near = view(p.ex - p.nx * 130, p.ez - p.nz * 130, 14, yaw, 1.1, -0.02, 720, 330);
      const up = view(p.ex - p.nx * 220, p.ez - p.nz * 220, 50, yaw, 1.1, 0.1, 720, 330);
      return row([{ w: 720, h: 330, px: near }, { w: 720, h: 330, px: up }]);
    });
  const parts = process.argv.includes('--pass') ? passShots() : process.argv.includes('--creek') ? creekShots() : process.argv.includes('--hills') ? [row(hills.slice(0, 2)), row(hills.slice(2))] : [row(eye.slice(0, 2)), row(eye.slice(2)), row(high.slice(0, 2)), row(high.slice(2)), { w: 560, h: 560, px: map() }];
  const img = stack(parts);
  const file = path.join(out, `border-${seed}${tag ? '-' + tag : ''}.png`);
  writePng(file, img.w, img.h, img.px);
  console.log('wrote', file);
}
