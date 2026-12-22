// 7g: bakes the animals into public/units/ in the crowd format (tools/bake/crowdFile.ts), and
// prints each one's checks: triangles, bones, frames, the foot-slide measure per gait and any
// planted leg that couldn't reach its hoof.
//
//   node tools/bake-animals.ts             every animal in ANIMAL_BAKES into public/units/
//   node tools/bake-animals.ts --only=horse   (with its other eleven coats, tools/bake/coats.ts, and its rider)
//   node tools/bake-animals.ts --only=pig   (or sheep, chicken: built in code, tools/bake/farm.ts, moved by farmMoves.ts and fowlMoves.ts; every colour)
//   node tools/bake-animals.ts --only=fish   (all four, or fish-pike: tools/bake/fish.ts, moved by fishMoves.ts)
//   node tools/bake-animals.ts --code      the code-built quadruped horse (owner picked the CC0 one,
//                                          2026-12-21) into reference/baked-animals/horse-code.bin
//
// The sources are CC0 GLBs in reference/packs/quaternius-animals/ (committed, so any checkout can bake; CREDITS.md says
// where each comes from).

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { FARM_COLOURS, farmBody, type FarmKind } from '../src/data/farmAnimals.ts';
import { FISH_KINDS, fishBody } from '../src/data/fish.ts';
import { HORSE_COATS, horseBody } from '../src/data/horseCoats.ts';
import { framesBytes, writeCrowdFile, type Baked } from './bake/crowdFile.ts';
import { ANIMAL_BAKES, bakeCodeHorse, bakeGlbAnimal, RIDER_BAKES, slide, type AnimalBake } from './bake/animals.ts';
import { COATS, paint } from './bake/coats.ts';
import { farmBake } from './bake/farmBake.ts';
import { fishBake } from './bake/fishMoves.ts';
import { CAST } from './bake/cast.ts';
import { bakeQuaternius } from './bake/quaternius.ts';
import { mountRider } from './bake/rider.ts';

const code = process.argv.includes('--code');
const OUT = code ? 'reference/baked-animals' : 'public/units';
fs.mkdirSync(OUT, { recursive: true });
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);

function write(name: string, b: Baked): string {
  const bytes = framesBytes(b.frames, true);
  const file = `frames-${createHash('sha1').update(bytes).digest('hex').slice(0, 10)}.bin`;
  if (!fs.existsSync(path.join(OUT, file))) fs.writeFileSync(path.join(OUT, file), bytes);
  const size = writeCrowdFile(path.join(OUT, `${name}.bin`), b, { file, type: 'half' });
  return `${name.padEnd(10)} ${b.positions.length / 3} verts, ${b.index.length / 3} tris, ${b.boneCount} bones, ${b.frames.length / 12 / b.boneCount} frames at ${b.fps} fps, ${(size / 1024).toFixed(0)} KB + ${file} (${(bytes.byteLength / 1024).toFixed(0)} KB)`;
}

function report(name: string, a: AnimalBake): void {
  console.log(write(name, a.baked));
  if (a.openLoops?.length) console.log(`  open loops (played a key longer, the last key easing into the first): ${a.openLoops.join(', ')}`);
  for (const c of a.baked.clips) {
    if (c.name.includes('(') || c.name === 'fall' || c.name === 'graze') continue;
    const s = slide(a.baked, a.hooves, c.name, c.speed || undefined);
    const st = a.stretched[c.name];
    console.log(`  ${c.name.padEnd(7)} ${c.count} frames, ${(c.speed ?? 0).toFixed(2)} m/s; hooves down ${s.stances} stances, worst drift ${s.worstCm.toFixed(2)} cm, lift while down ${s.liftCm.toFixed(2)} cm, lowest ${s.lowCm.toFixed(2)} cm${a.reach?.[c.name] !== undefined ? `, leg end off its goal ${a.reach[c.name]!.toFixed(2)} cm` : ''}${st ? `; ${st} frames a planted leg can't reach` : ''}`);
  }
}

const baked = new Map<string, AnimalBake>();
if (code) report('horse-code', bakeCodeHorse());
else {
  for (const a of ANIMAL_BAKES) {
    if (only && only !== a.name && !RIDER_BAKES.some((r) => r.name === only && r.animal === a.name)) continue;
    if (!fs.existsSync(a.file)) {
      console.log(`${a.name}: ${a.file} is missing (see CREDITS.md for where it comes from); skipped`);
      continue;
    }
    const b = bakeGlbAnimal(a);
    baked.set(a.name, b);
    if (!only || only === a.name) report(a.name, b);
    // The other coats: bodies of their own on the horse's frames file.
    if (a.name === 'horse' && (!only || only === 'horse')) for (const c of HORSE_COATS.slice(1)) console.log(write(horseBody(c), paint(b.baked, b.boneNames!, COATS[c])));
  }
  for (const k of Object.keys(FARM_COLOURS) as FarmKind[]) {
    if (only && only !== k) continue;
    for (const c of FARM_COLOURS[k]) {
      const m = farmBake(k, c), far = Math.max(...Object.values(m.miss));
      if (m.baked.positions.length / 3 >= 65536) throw new Error(`${k} ${c}: too many corners for one file`);
      console.log(write(farmBody(k, c), m.baked) + (far > 0.0005 ? `; a leg misses its foot by ${(far * 1000).toFixed(1)} mm` : ''));
    }
  }
  for (const k of FISH_KINDS) if (!only || only === 'fish' || only === fishBody(k)) {
    const m = fishBake(k);
    console.log(write(fishBody(k), m.baked) + `; swims ${m.baked.clips[1]!.speed!.toFixed(2)}, darts ${m.baked.clips[2]!.speed!.toFixed(2)} m/s`);
  }
  for (const r of RIDER_BAKES) {
    const a = baked.get(r.animal);
    if (!a || (only && only !== r.name && only !== r.animal)) continue;
    const who = CAST.find((c) => c.name === r.rider);
    if (!who) throw new Error(`no cast member ${r.rider}`);
    const q = bakeQuaternius({ ...who, clips: { ...who.clips, idle: r.clip }, astride: r.astride });
    const m = mountRider(a.baked, q.baked, { saddleBone: a.boneNames!.indexOf(r.saddleBone), riderClip: r.clip, pelvisBone: q.boneNames.indexOf('pelvis'), nudge: r.nudge });
    report(r.name, { ...a, baked: m.baked });
    console.log(`  seat at y ${m.seat.y.toFixed(2)} m, z ${m.seat.z.toFixed(2)} m; ${q.baked.positions.length / 3} rider verts, ${q.baked.boneCount} rider bones`);
  }
}

// Frames files no crowd file in the folder names any more (an animal's old frames) are removed;
// the people's are named by their own files, so they stay.
const named = new Set<string>();
for (const f of fs.readdirSync(OUT)) {
  if (!f.endsWith('.bin') || f.startsWith('frames-')) continue;
  const buf = fs.readFileSync(path.join(OUT, f));
  const h = JSON.parse(buf.subarray(4, 4 + buf.readUInt32LE(0)).toString()) as { frames?: { file: string } };
  if (h.frames) named.add(h.frames.file);
}
for (const f of fs.readdirSync(OUT)) if (/^frames-[0-9a-f]+\.bin$/.test(f) && !named.has(f)) (fs.rmSync(path.join(OUT, f)), console.log(`removed ${f} (no crowd file names it)`));
