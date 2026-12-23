// Do villagers walk through things? A bot-grown town on the real sim, its villagers drawn as the
// game draws them (villagerLife.ts, then motion.ts) among the drawn forest and yard props, no browser.
//   node tools/collision-check.ts [seeds=1,2,3] [--days=20] [--minutes=3] [--raid] [--verbose]
// Counts, per metre walked: steps through a trunk, bush, boulder, yard prop, lamp post, rock pile or camp (a step that crosses
// more than the outer fifth of its circle), steps through a building they have no business in, and
// jumps (more than 0.25 m in one 30th of a second). PASS when nobody goes through anything.

import * as THREE from 'three';
import { createForest } from '../src/render/city/forest.ts';
import { createTownProps } from '../src/render/city/townProps.ts';
import { campCircles, campsOf, pileCircles, pilesOf } from '../src/render/landSolids.ts';
import { createMotion } from '../src/render/motion.ts';
import { createLife } from '../src/render/villagerLife.ts';
import { BOT_EVERY, botCommands } from '../src/sim/bot.ts';
import { BUILDINGS, DAY_TICKS, TICK_HZ, TILE } from '../src/sim/config.ts';
import { useValley } from '../src/sim/land.ts';
import { NO_RAIDS } from '../src/sim/raids.ts';
import { roadMask } from '../src/sim/roads.ts';
import { step } from '../src/sim/sim.ts';
import { createState } from '../src/sim/state.ts';
import type { Building, SimState } from '../src/sim/types.ts';
import { valleyFor } from '../src/sim/valley.ts';

/** Farther than this (m) in a thirtieth of a second is a jump: a villager running for their life covers 0.14. */
const JUMP = 0.25;

export interface Walked { metres: number; circles: number; buildings: number; jumps: number; stuck: number; where: string[] }

/** A town the bot grew for `days`, raids off. */
export function grownTown(seed: number, days: number): SimState {
  const s = createState(seed);
  s.nextRaid = NO_RAIDS;
  while (s.tick < days * DAY_TICKS) step(s, s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
  return s;
}

/** How near the segment a→b comes to (x, z). */
function nearest(ax: number, az: number, bx: number, bz: number, x: number, z: number): number {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  const t = l > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l)) : 0;
  return Math.hypot(ax + dx * t - x, az + dz * t - z);
}

/** Watches the town for `ticks`: what its villagers walk through as drawn. `raidAt`: a raid then sends them running. */
export function watchTown(s: SimState, ticks: number, raidAt = -1): Walked {
  useValley(valleyFor(s.seed));
  const scene = new THREE.Scene();
  const forest = createForest(scene), props = createTownProps(scene), motion = createMotion();
  const life = createLife((x, z, r) => motion.obstacles.clear(x, z, r), () => motion.obstacles.rev, (x0, z0, x1, z1) => motion.obstacles.near(x0, z0, x1, z1));
  const out: Walked = { metres: 0, circles: 0, buildings: 0, jumps: 0, stuck: 0, where: [] };
  const last = new Map<number, { x: number; z: number; still: number }>();
  let key = '', rocks: number[] = [], rocksAt = '', grid = -1, circles: number[][] = [];
  const cells = new Map<number, number[][]>();
  const cell = (x: number, z: number): number => Math.floor(z / 4) * 1000 + Math.floor(x / 4);
  for (let i = 0; i < ticks; i++) {
    const roads = roadMask(s);
    forest.update(s, roads, s.roadRev * 1e6 + s.gridRev);
    props.update(s, roads, s.roadRev);
    const lamps = s.buildings.filter((b) => b.kind === 'lamp').flatMap((b) => [(b.x + 0.5) * TILE, (b.y + 0.5) * TILE, 0.28]);
    const at = `${s.nodeRev}|${s.gridRev}|${s.regions.map((r) => `${r.camp}${r.revealed}`).join()}`;
    if (at !== rocksAt) (rocksAt = at), (rocks = [...pileCircles(pilesOf(s), false), ...campCircles(campsOf(s))]);
    const k = `${forest.obstacleRev}|${props.obstacleRev}|${lamps.join()}|${rocks.join()}`;
    if (k !== key) {
      key = k;
      motion.obstacles.setCircles([forest.obstacles, props.obstacles, new Float32Array(rocks)]);
      circles = [];
      cells.clear();
      for (const l of [forest.obstacles, props.obstacles, lamps, rocks]) for (let j = 0; j < l.length; j += 3) circles.push([l[j]!, l[j + 1]!, l[j + 2]!]);
      for (const c of circles) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const at = cell(c[0]! + dx * 4, c[1]! + dz * 4), list = cells.get(at);
        if (list) list.push(c);
        else cells.set(at, [c]);
      }
      // Whatever just appeared may stand where somebody is: look afresh.
      last.clear();
    }
    if (s.gridRev !== grid) {
      grid = s.gridRev;
      motion.obstacles.setBuildings(s);
      last.clear();
    }
    motion.tick(s);
    life.tick(s);
    motion.obstacles.fire = life.hearth();
    step(s, i === raidAt ? [{ t: 'raid', size: 12 }] : s.tick % BOT_EVERY === 0 ? botCommands(s) : []);
    life.move(s, 1 / TICK_HZ);
    motion.place(s, (u) => [u.x, u.z], 1 / TICK_HZ, (id) => life.at(id));
    const byId = new Map<number, Building>(s.buildings.map((b) => [b.id, b]));
    for (const u of s.units) {
      if (u.kind !== 'villager') continue;
      const a = life.at(u.id), b = motion.body(u.id);
      // The first second they're still being put where the town was picked up.
      if (!a || !b || a.hidden || i < TICK_HZ) { last.delete(u.id); continue; }
      const p = last.get(u.id);
      if (!p) { last.set(u.id, { x: b.x, z: b.z, still: 0 }); continue; }
      const d = Math.hypot(b.x - p.x, b.z - p.z);
      out.metres += d;
      if (d > JUMP) (out.jumps++, out.where.push(`tick ${i} villager ${u.id} jumps ${d.toFixed(2)} m at ${b.x.toFixed(1)},${b.z.toFixed(1)}`));
      // On foot, wanting to go on, and getting nowhere.
      p.still = !a.fixed && !a.act && a.speed > 0.5 && d < 0.004 ? p.still + 1 : 0;
      if (p.still === 3 * TICK_HZ) (out.stuck++, out.where.push(`tick ${i} villager ${u.id} stuck at ${b.x.toFixed(1)},${b.z.toFixed(1)}`));
      if (d > 0.002) {
        const hit = (cells.get(cell(b.x, b.z)) ?? []).find((c) => nearest(p.x, p.z, b.x, b.z, c[0]!, c[1]!) < c[2]! * 0.8);
        if (hit) (out.circles++, out.where.push(`tick ${i} villager ${u.id} through (${hit.map((n) => n.toFixed(1)).join(', ')}) at ${b.x.toFixed(1)},${b.z.toFixed(1)}`));
        // The yards people work inside (a farm, a smithy, a smelter) are theirs to walk in.
        const t = byId.get(s.grid[Math.floor(b.z / TILE) * roads.length ** 0.5 + Math.floor(b.x / TILE)]!);
        // 9a: through a house's open front door is the way in.
        const inDoor = a.step !== null && t?.id === a.step.b && (life.doors.get(t.id) ?? 0) > 0.7;
        if (t && !inDoor && t.work <= 0 && !['farm', 'smithy', 'smelter', 'gate', 'lamp'].includes(t.kind)) {
          const n = BUILDINGS[t.kind].size * TILE, deep = Math.min(b.x - t.x * TILE, (t.x * TILE + n) - b.x, b.z - t.y * TILE, (t.y * TILE + n) - b.z);
          if (deep > 0.4) (out.buildings++, out.where.push(`tick ${i} villager ${u.id} in a ${t.kind} (${deep.toFixed(2)} m) at ${b.x.toFixed(1)},${b.z.toFixed(1)}`));
        }
      }
      p.x = b.x;
      p.z = b.z;
    }
  }
  useValley(null);
  return out;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const opt = (k: string, d: number): number => Number(args.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d);
  const seeds = (args.find((a) => !a.startsWith('--')) ?? '1,2,3').split(',').map(Number);
  let bad = 0;
  for (const seed of seeds) {
    const ticks = Math.round(opt('minutes', 3) * 60 * TICK_HZ);
    const w = watchTown(grownTown(seed, opt('days', 20)), ticks, args.includes('--raid') ? Math.round(ticks / 2) : -1);
    bad += w.circles + w.buildings + w.jumps + w.stuck;
    console.log(`seed ${seed}: ${w.metres.toFixed(0)} m walked; through trees and props ${w.circles}, through buildings ${w.buildings}, jumps ${w.jumps}, stuck ${w.stuck}`);
    if (args.includes('--verbose')) for (const l of w.where.slice(0, 40)) console.log(`  ${l}`);
  }
  console.log(bad ? 'FAIL' : 'PASS');
  if (bad) process.exitCode = 1;
}
