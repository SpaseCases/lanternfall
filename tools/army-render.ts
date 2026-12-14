// M7: top-down frame strips of squad fights (no browser), to see formations, flanks and wall duty.
// Usage: node tools/army-render.ts [seed=1] [outDir=/mnt/project-files/lanternfall/m7-screens]
// Each scenario is four frames left to right. Blue: spears, gold: swords, green: archers, red: raiders,
// brown: rams, a white cross: a squad's banner, grey: buildings, dark: the keep.

import fs from 'node:fs';
import path from 'node:path';
import { TICK_HZ, TILE } from '../src/sim/config.ts';
import { step } from '../src/sim/sim.ts';
import { siegeTown, OUTER_RING } from '../src/sim/town.ts';
import type { SimState } from '../src/sim/types.ts';
import { writePng } from './png.ts';
import { band, field, keepCentre, menOf, squadOut } from './squad-check.ts';

const PX = 5; // pixels per metre
const VIEW = 72; // metres across a frame
const W = VIEW * PX;
const GAP = 6;

type RGB = [number, number, number];
const COL: Record<string, RGB> = { spear: [70, 120, 220], sword: [230, 190, 60], archer: [80, 180, 80], raider: [220, 50, 40], ram: [140, 90, 40], general: [255, 255, 255] };

function frame(s: SimState, cx: number, cz: number): Uint8Array {
  const img = new Uint8Array(W * W * 3);
  for (let i = 0; i < W * W; i++) img.set([92, 108, 70], i * 3);
  const dot = (x: number, z: number, r: number, c: RGB): void => {
    const px = Math.round((x - cx + VIEW / 2) * PX);
    const pz = Math.round((z - cz + VIEW / 2) * PX);
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r + r) continue;
        const X = px + dx;
        const Y = pz + dy;
        if (X >= 0 && Y >= 0 && X < W && Y < W) img.set(c, (Y * W + X) * 3);
      }
  };
  for (const b of s.buildings) {
    const n = b.kind === 'keep' ? 3 : b.kind === 'barracks' ? 3 : 1;
    const c: RGB = b.kind === 'keep' ? [50, 45, 40] : b.kind === 'gate' ? [120, 90, 60] : [150, 150, 145];
    for (let y = 0; y < n * TILE * PX; y++)
      for (let x = 0; x < n * TILE * PX; x++) {
        const X = Math.round((b.x * TILE - cx + VIEW / 2) * PX) + x;
        const Y = Math.round((b.y * TILE - cz + VIEW / 2) * PX) + y;
        if (X >= 0 && Y >= 0 && X < W && Y < W) img.set(c, (Y * W + X) * 3);
      }
  }
  const type = new Map(s.squads.map((q) => [q.id, q.type]));
  for (const u of s.units) {
    if (u.hp <= 0 || u.kind === 'villager') continue;
    const k = u.kind === 'soldier' ? type.get(u.squad) ?? 'spear' : u.kind;
    dot(u.x, u.z, u.kind === 'ram' ? 4 : 2, COL[k] ?? [255, 0, 255]);
  }
  for (const q of s.squads) {
    const men = menOf(s, q).filter((u) => u.hp > 0);
    if (!men.length) continue;
    const x = men.reduce((a, u) => a + u.x, 0) / men.length;
    const z = men.reduce((a, u) => a + u.z, 0) / men.length;
    for (let d = -5; d <= 5; d++) {
      dot(x + d / PX, z, 0, [255, 255, 255]);
      dot(x, z + d / PX, 0, [255, 255, 255]);
    }
  }
  return img;
}

function strip(file: string, frames: Uint8Array[]): void {
  const w = frames.length * W + (frames.length - 1) * GAP;
  const out = new Uint8Array(w * W * 3).fill(20);
  frames.forEach((f, i) => {
    for (let y = 0; y < W; y++) out.set(f.subarray(y * W * 3, (y + 1) * W * 3), (y * w + i * (W + GAP)) * 3);
  });
  writePng(file, w, W, out);
}

const run = (s: SimState, seconds: number): void => {
  for (let i = 0; i < seconds * TICK_HZ && s.outcome === 'playing'; i++) step(s);
};

/** Takes a frame now, then after each of `at` seconds (from now). */
function shots(s: SimState, cx: number, cz: number, at: number[]): Uint8Array[] {
  const out = [frame(s, cx, cz)];
  let t = 0;
  for (const a of at) {
    run(s, a - t);
    t = a;
    out.push(frame(s, cx, cz));
  }
  return out;
}

const seed = Number(process.argv[2] ?? 1);
const dir = process.argv[3] ?? '/mnt/project-files/lanternfall/m7-screens';
fs.mkdirSync(dir, { recursive: true });

{
  // Hold the line: 12 spears across the road of 12 raiders.
  const s = field(seed);
  const [kx, kz] = keepCentre(s);
  squadOut(s, 'spear', 12, kx, kz - 18, 0, -1);
  band(s, 12, kx, kz - 50);
  strip(path.join(dir, 'top-hold-line.png'), shots(s, kx, kz - 22, [10, 16, 30]));
}
{
  // Archers screen behind spears.
  const s = field(seed);
  const [kx, kz] = keepCentre(s);
  squadOut(s, 'spear', 12, kx, kz - 18, 0, -1);
  squadOut(s, 'archer', 10, kx + 6, kz - 10, 0, -1);
  run(s, 6);
  band(s, 12, kx, kz - 60);
  strip(path.join(dir, 'top-archers.png'), shots(s, kx, kz - 24, [10, 18, 30]));
}
{
  // Flank: spears hold, swords swing round the side.
  const s = field(seed);
  const [kx, kz] = keepCentre(s);
  squadOut(s, 'spear', 12, kx, kz - 18, 0, -1);
  const sw = squadOut(s, 'sword', 8, kx, kz - 9, 0, -1);
  band(s, 24, kx, kz - 46);
  run(s, 12);
  const r = s.units.filter((u) => u.kind === 'raider');
  step(s, [{ t: 'order', squad: sw.id, order: 'charge', x: r.reduce((a, u) => a + u.x, 0) / r.length, z: r.reduce((a, u) => a + u.z, 0) / r.length }]);
  strip(path.join(dir, 'top-flank.png'), shots(s, kx, kz - 22, [4, 9, 18]));
}
{
  // Man the walls of the closed ring.
  const s = siegeTown('closed', seed);
  const o = OUTER_RING.closed;
  const [kx] = keepCentre(s);
  const q = squadOut(s, 'spear', 12, kx, (o.min + 4) * TILE, 0, -1);
  step(s, [{ t: 'order', squad: q.id, order: 'walls', x: kx, z: o.min * TILE }]);
  run(s, 12);
  band(s, 12, kx, o.min * TILE - 30);
  strip(path.join(dir, 'top-walls.png'), shots(s, kx, o.min * TILE - 4, [12, 20, 35]));
}
console.log(`wrote 4 strips to ${dir}`);
