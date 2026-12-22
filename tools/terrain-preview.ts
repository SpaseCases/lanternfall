// A software preview of M3c's land (no browser or GPU needed): a height-field ray caster that
// draws the hills, woods (as a canopy layer) and haze from src/render/city/terrain.ts, looking
// out from the valley, plus a top-down map. Not the game's renderer: no buildings, units or
// pixel pass, and trees are a dark canopy, not models. For judging the shape of the land.
//
//   node tools/terrain-preview.ts [outDir=milestones/3c-terrain-preview] [--before]
//
// --before draws M3b's land the same way: a flat wild plane and an even scatter of trees.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { GRID, TILE } from '../src/sim/config.ts';
import { hash2 } from '../src/sim/rng.ts';
import { edgeDistance, forestDensity, meadowDry, SEASON_DRY, SEASON_GRASS, terrainColour, terrainHeight, valueNoise } from '../src/render/city/terrain.ts';

const SPAN = GRID * TILE;
const before = process.argv.includes('--before');
const outDir = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'milestones/3c-terrain-preview';

type RGB = [number, number, number];
const hex = (c: number): RGB => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
const lerp = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function writePng(file: string, w: number, h: number, rgb: Uint8Array): void {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    Buffer.from(rgb.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
  }
  const crcTable = new Int32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c;
  });
  const crc = (b: Buffer): number => {
    let c = -1;
    for (const x of b) c = crcTable[(c ^ x) & 255]! ^ (c >>> 8);
    return (c ^ -1) >>> 0;
  };
  const chunk = (type: string, data: Buffer): Buffer => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

// ---------- the land, as this preview sees it ----------

const OLD_WILD = hex(0x4d6b3a);
const PINE = hex(0x38573a);
const SKY_Z = hex(before ? 0x9cc8e8 : 0x5d86b4);
const SKY_H = hex(before ? 0x9cc8e8 : 0xbfc8cb);
const SUN = [0.25, 0.62, 0.74];
const HAZE = 0.0021;

/** M3b's even scatter, as a canopy height: a tree on a 3 m cell where its hash says so. */
function oldTree(x: number, z: number): number {
  const d = edgeDistance(x, z);
  if (d < 5 || x < -90 || z < -90 || x > SPAN + 90 || z > SPAN + 90) return 0;
  const cx = Math.floor(x / 3);
  const cz = Math.floor(z / 3);
  return hash2(cx * 977 + cz, 5) < 0.12 ? 4.5 : 0;
}

/** Ground or canopy height, and its colour before light. */
function sample(x: number, z: number): [number, RGB] {
  if (before) {
    const t = oldTree(x, z);
    const inValley = edgeDistance(x, z) === 0;
    return [t, t > 0 ? PINE : inValley ? hex(0x6f9f4a) : OLD_WILD];
  }
  const h = terrainHeight(x, z);
  const d = edgeDistance(x, z);
  if (d === 0) return [0, lerp(hex(SEASON_GRASS.summer), hex(SEASON_DRY.summer), meadowDry(x, z))];
  const f = forestDensity(x, z);
  // Woods as a canopy: up to ~9 m over the ground where they're thick (out to the far woods).
  const crowns = 0.55 + 0.45 * valueNoise(x / 2.5, z / 2.5, 7);
  const canopy = d < 220 && f > 0.25 ? 8 * Math.min(1, (f - 0.25) / 0.35) * crowns : 0;
  const nx = terrainHeight(x + 1, z) - terrainHeight(x - 1, z);
  const nz = terrainHeight(x, z + 1) - terrainHeight(x, z - 1);
  const slope = 1 - 2 / Math.hypot(nx, 2, nz);
  const ground: [number, number, number] = [0, 0, 0];
  terrainColour(x, z, h, slope, 'summer', ground);
  return [h + canopy, canopy > 0 ? lerp(ground, PINE, Math.min(1, canopy / 4)) : ground];
}

function shade(x: number, z: number, c: RGB): RGB {
  const e = 1.5;
  const hx = sample(x + e, z)[0] - sample(x - e, z)[0];
  const hz = sample(x, z + e)[0] - sample(x, z - e)[0];
  const n = [-hx, 2 * e, -hz];
  const l = Math.hypot(n[0]!, n[1]!, n[2]!);
  const dot = Math.max(0, (n[0]! * SUN[0]! + n[1]! * SUN[1]! + n[2]! * SUN[2]!) / l);
  const k = 0.45 + 0.75 * dot;
  return [c[0] * k, c[1] * k, c[2] * k];
}

// ---------- views ----------

function view(file: string, cx: number, cz: number, camY: number, yaw: number, pitchPx: number): void {
  const W = 960;
  const H = 420;
  const img = new Uint8Array(W * H * 3);
  const focal = W * 0.62;
  const horizon = H * 0.42 + pitchPx;
  for (let y = 0; y < H; y++) {
    const up = Math.max(0, Math.min(1, (horizon - y) / (H * 0.9)));
    const c = lerp(SKY_H, SKY_Z, Math.pow(up, 0.55));
    for (let x = 0; x < W; x++) img.set(c.map((v) => Math.round(Math.min(1, v) * 255)), (y * W + x) * 3);
  }
  for (let col = 0; col < W; col++) {
    const a = yaw + Math.atan((col - W / 2) / focal);
    const dx = Math.sin(a);
    const dz = -Math.cos(a);
    const corr = Math.cos(a - yaw);
    let ybuf = H;
    for (let t = 1; t < 950 && ybuf > 0; t += 0.4 + t * 0.012) {
      const x = cx + dx * t;
      const z = cz + dz * t;
      const [h, base] = sample(x, z);
      const sy = Math.floor(horizon + ((camY - h) / (t * corr)) * focal);
      if (sy >= ybuf) continue;
      const lit = shade(x, z, base);
      const fog = 1 - Math.exp(-((HAZE * t) ** 2));
      const c = lerp(lit, SKY_H, before ? Math.max(0, Math.min(1, (t - 160) / 300)) : fog);
      const px = c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255));
      for (let y = Math.max(0, sy); y < ybuf; y++) img.set(px, (y * W + col) * 3);
      ybuf = Math.max(0, sy);
    }
  }
  writePng(file, W, H, img);
}

function map(file: string): void {
  const S = 512;
  const R = 700;
  const img = new Uint8Array(S * S * 3);
  for (let j = 0; j < S; j++) {
    for (let i = 0; i < S; i++) {
      const x = SPAN / 2 - R + (i / S) * 2 * R;
      const z = SPAN / 2 - R + (j / S) * 2 * R;
      const [, base] = sample(x, z);
      const c = shade(x, z, base);
      img.set(c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255)), (j * S + i) * 3);
    }
  }
  writePng(file, S, S, img);
}

fs.mkdirSync(outDir, { recursive: true });
const tag = before ? 'before' : 'after';
// From the valley's south edge, up where the overhead camera sits, looking north and east.
view(path.join(outDir, `${tag}-north.png`), SPAN / 2, SPAN + 30, 38, 0, 40);
view(path.join(outDir, `${tag}-east.png`), SPAN / 2, SPAN / 2, 30, Math.PI / 2, 30);
if (!before) map(path.join(outDir, 'after-map.png'));
console.log(`wrote ${tag} views to ${outDir}`);
