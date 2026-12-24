// Bakes the villagers into public/units/: node tools/bake-villagers.ts [outDir=public/units] [--only=farmer,kirtle] [--no-far]
// No install needed: the skeleton and clips are read from reference/quaternius/ and everything
// else is code (tools/people/). Each group (men, women, elder) shares one frames file.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { bakeClip, boneNames, CLIPS, GROUPS, restOf, type GroupName } from './people/rig.ts';
import { clipHeads, framesFile, pack, skinned, writeBin } from './people/crowdBin.ts';
import { farther } from './people/farther.ts';
import { ALL_VILLAGERS } from './people/cast.ts';
import { writeFrames } from './unitFile.ts';

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith('--')) ?? 'public/units';
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const FAR = 900; // triangles
fs.mkdirSync(dir, { recursive: true });

const want = ALL_VILLAGERS.filter((v) => !only || only.includes(v.name));
for (const gn of Object.keys(GROUPS) as GroupName[]) {
  const mine = want.filter((v) => v.group === gn);
  if (!mine.length) continue;
  const rest = restOf(GROUPS[gn]);
  const some = args.find((a) => a.startsWith('--clips='))?.slice(8).split(','); // a quick look at a few
  const clips = CLIPS.filter((c) => !some || some.includes(c)).map((c) => bakeClip(rest, c));
  const bytes = framesFile(clips);
  const file = `frames-${crypto.createHash('sha1').update(bytes).digest('hex').slice(0, 10)}.bin`;
  const bones = boneNames(rest.g).length;
  writeFrames(path.join(dir, file), bytes, bones * 12);
  const heads = clipHeads(clips);
  console.log(`${gn}: ${bones} bones, ${heads.reduce((a, c) => a + c.count, 0)} frames, ${bytes.length} bytes, ${file}; ground speed ${heads.filter((c) => c.speed).map((c) => `${c.name} ${c.speed}`).join(', ')}`);
  for (const v of mine) {
    const body = skinned(v.look, rest);
    for (const [name, cs] of [[`villager-${v.name}`, body], ...(args.includes('--no-far') ? [] : [[`villager-${v.name}-far`, farther(body, FAR)]])] as [string, typeof body][]) {
      const p = pack(cs);
      const size = writeBin(path.join(dir, `${name}.bin`), p, bones, heads, file);
      console.log(`  ${name}: ${p.index.length / 3} triangles, ${p.positions.length / 3} vertices, ${size} bytes`);
    }
  }
}
