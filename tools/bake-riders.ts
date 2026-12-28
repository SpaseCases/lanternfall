// 7g: bakes the lance riders into public/units/ (src/data/riders.ts says how to draw one):
//   node tools/bake-riders.ts [outDir=public/units] [--only=plain|war]
// Man, lance, shield, saddlery and reins, from code, on the horse's own movements (public/units/horse.bin: bake that
// first if it changes). The outfits share one frames file; the war bodies have another, as their horse wears more.
// Every frame is the one tools/tack-check.ts looks at. About 40 s each: run plain and war side by side.

import { createHash } from 'node:crypto';
import path from 'node:path';
import { GENERAL_RIDER, HORSE_SLOTS, LANCERS, LORD_RIDER, RAIDER_RIDERS, WAR_LANCERS } from '../src/data/riders.ts';
import { framesBytes, writeCrowdFile, type Baked } from './bake/crowdFile.ts';
import { horse } from './people/army/mount.ts';
import { boneList, figure, lancer, part, take, type RideClip } from './people/army/ridden.ts';
import { generalRider, lordRider, raiderRider, type Carry } from './people/army/rider.ts';
import { corners } from './people/army/trim.ts';
import { pack } from './people/crowdBin.ts';
import { writeFrames } from './unitFile.ts';

/** 8b: what he sees of himself in the saddle: from the waist down, the saddlery, and (`arm`) the hand on the reins. */
const eyes = (arm: boolean) => part(figure(generalRider('general-sword'), true), (seg, kind, bone) => seg !== 'man' || kind === 'leg' || kind === 'skirt' || kind === 'belt' || (kind === 'body' && /^(pelvis|spine_0[12])$/.test(bone)) || (arm && /_l$/.test(kind) && /^(lowerarm|hand)_l$/.test(bone)));
const args = process.argv.slice(2), dir = args.find((a) => !a.startsWith('--')) ?? 'public/units', only = args.find((a) => a.startsWith('--only='))?.slice(7), h = horse();
for (const war of [false, true]) {
  if (only && only !== (war ? 'war' : 'plain')) continue;
  const bones = boneList(war), clips: Baked['clips'] = [], all: number[] = [];
  for (const carry of ['up', 'low'] as Carry[]) {
    const first = clips.length;
    for (const slot of HORSE_SLOTS) {
      const name = carry === 'low' ? `${slot}-low` : slot;
      if (slot === 'graze') { clips.push({ ...clips[first]!, name: `${name} (idle)` }); continue; }
      const t = take(lancer(0), slot as RideClip, carry, war), speed = h.clip(slot).speed;
      clips.push({ name, start: all.length / 12 / bones.length, count: t.frames.length, seconds: t.frames.length / h.fps, ...(speed ? { speed } : {}) });
      for (const f of t.frames) for (const b of bones) { const m = f.get(b); if (!m || !m.every(Number.isFinite)) throw new Error(`${name}: no place for bone ${b}`); all.push(...m); }
    }
  }
  const frames = Float32Array.from(all), bytes = framesBytes(frames, true), file = `frames-${createHash('sha1').update(bytes).digest('hex').slice(0, 10)}.bin`;
  writeFrames(path.join(dir, file), bytes, bones.length * 12);
  console.log(`${war ? 'war' : 'plain'}: ${bones.length} bones, ${all.length / 12 / bones.length} frames, ${file} ${(bytes.length / 1024).toFixed(0)} KB`);
  // 8: the raiders' horsemen sit as the plain lancers do.
  const all_ = (f: ReturnType<typeof lancer>) => () => figure(f, war).r;
  const who: [string, () => ReturnType<typeof part>][] = war
    ? [...WAR_LANCERS.map((n, k) => [n, all_(lancer(k))] as [string, () => ReturnType<typeof part>]),
      [GENERAL_RIDER.sword, all_(generalRider('general-sword'))], [GENERAL_RIDER.lance, all_(generalRider('lance'))], [GENERAL_RIDER.eyes, () => eyes(true)], [GENERAL_RIDER.eyesFree, () => eyes(false)],
      [GENERAL_RIDER.tack, () => part(figure(generalRider('general-sword'), true), (seg) => seg === 'tack')]]
    : [...LANCERS.map((n, k) => [n, all_(lancer(k))] as [string, () => ReturnType<typeof part>]), ...RAIDER_RIDERS.map((n, k) => [n, all_(raiderRider(k))] as [string, () => ReturnType<typeof part>]), [LORD_RIDER, all_(lordRider())]];
  who.forEach(([name, rigged]) => {
    const r = rigged(), p = pack(corners(r, bones));
    const size = writeCrowdFile(path.join(dir, `${name}.bin`), { ...p, index: Uint32Array.from(p.index), frames, boneCount: bones.length, clips, fps: h.fps }, { file, type: 'half' });
    console.log(`  ${name}: slots ${[...new Set(r.slot)].sort().join(' ')}, ${p.index.length / 3} triangles, ${p.positions.length / 3} corners, ${(size / 1024).toFixed(0)} KB`);
  });
}
