// 7g: bakes the animals into public/units/ in the crowd format (tools/bake/crowdFile.ts), and
// prints each one's checks: triangles, bones, frames, the foot-slide measure per gait and any
// planted leg that couldn't reach its hoof.
//
//   node tools/bake-animals.ts             every animal in ANIMAL_BAKES into public/units/
//   node tools/bake-animals.ts --only=horse   (with its other eleven coats, tools/bake/coats.ts; the lance riders: tools/bake-riders.ts)
//   node tools/bake-animals.ts --only=pig   (or sheep, chicken: built in code, tools/bake/farm.ts, moved by farmMoves.ts and fowlMoves.ts; every colour)
//   node tools/bake-animals.ts --only=fish   (all four, or fish-pike: tools/bake/fish.ts, moved by fishMoves.ts)
//   node tools/bake-animals.ts --only=thin   (the light -far bodies for herds, from the baked files: tools/bake/thin.ts; done after any farm animal too)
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
import { ANIMAL_BAKES, bakeCodeHorse, bakeGlbAnimal, slide, type AnimalBake } from './bake/animals.ts';
import { COATS, paint } from './bake/coats.ts';
import { farmBake } from './bake/farmBake.ts';
import { fishBake } from './bake/fishMoves.ts';
import { THIN, thin } from './bake/thin.ts';
import { readUnit, writeFrames } from './unitFile.ts';

const code = process.argv.includes('--code');
const OUT = code ? 'reference/baked-animals' : 'public/units';
fs.mkdirSync(OUT, { recursive: true });
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);

function write(name: string, b: Baked): string {
  const bytes = framesBytes(b.frames, true);
  const file = `frames-${createHash('sha1').update(bytes).digest('hex').slice(0, 10)}.bin`;
  if (!fs.existsSync(path.join(OUT, file))) writeFrames(path.join(OUT, file), bytes, b.boneCount * 12);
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

if (code) report('horse-code', bakeCodeHorse());
else {
  for (const a of ANIMAL_BAKES) {
    if (only && only !== a.name) continue;
    if (!fs.existsSync(a.file)) {
      console.log(`${a.name}: ${a.file} is missing (see CREDITS.md for where it comes from); skipped`);
      continue;
    }
    const b = bakeGlbAnimal(a);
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
}

if (!code) for (const [k, want] of Object.entries(THIN)) {
  if (only && only !== 'thin' && only !== k) continue;
  for (const name of k in FARM_COLOURS ? FARM_COLOURS[k as FarmKind].map((c) => farmBody(k as FarmKind, c)) : [k]) console.log(`${name}-far: ${thin(path.join(OUT, `${name}.bin`), path.join(OUT, `${name}-far.bin`), want)}`);
}

// Frames files no crowd file in the folder names any more (an animal's old frames) are removed;
// the people's are named by their own files, so they stay.
const named = new Set<string>();
for (const f of fs.readdirSync(OUT)) {
  if (!f.endsWith('.bin') || f.startsWith('frames-')) continue;
  const buf = readUnit(path.join(OUT, f));
  const h = JSON.parse(buf.subarray(4, 4 + buf.readUInt32LE(0)).toString()) as { frames?: { file: string } };
  if (h.frames) named.add(h.frames.file);
}
for (const f of fs.readdirSync(OUT)) if (/^frames-[0-9a-f]+\.bin$/.test(f) && !named.has(f)) (fs.rmSync(path.join(OUT, f)), console.log(`removed ${f} (no crowd file names it)`));
