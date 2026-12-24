// Bakes the raiders, soldiers and general into public/units/:
//   node tools/bake-army.ts [outDir=public/units] [--only=raiders,swords]
// No install needed: every body, weapon and clip is code (tools/people/army/). Everyone who moves
// alike shares one frames file. Raiders and soldiers also get a light body for far away (-far).

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ARMY_CLIPS } from '../src/data/armyClips.ts';
import { ARMY_FILES } from './people/army/files.ts';
import { buildFighter } from './people/army/cast.ts';
import { bakeKind, BONES_OF, fighterOf, KINDS, type Kind } from './people/army/clips.ts';
import { corners, far, near } from './people/army/trim.ts';
import { clipHeads, framesFile, pack, writeBin, type ClipHead } from './people/crowdBin.ts';
import type { ClipOut } from './people/rig.ts';
import { writeFrames } from './unitFile.ts';

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith('--')) ?? 'public/units';
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
fs.mkdirSync(dir, { recursive: true });

for (const kind of (Object.keys(KINDS) as Kind[]).filter((k) => !only || only.includes(k))) {
  const bones = BONES_OF(kind), who = KINDS[kind].map(fighterOf);
  const baked = bakeKind(kind, who.map((f) => buildFighter(f, { dirs: 4, rig: true })));
  const clips = baked.map((c) => ({ id: c.id, count: c.count, seconds: c.seconds, speed: c.speed, frames: c.frames }) as unknown as ClipOut);
  const bytes = framesFile(clips);
  const file = `frames-${crypto.createHash('sha1').update(bytes).digest('hex').slice(0, 10)}.bin`;
  writeFrames(path.join(dir, file), bytes, bones.length * 12);
  // In the list's order; what this kind doesn't have (kneeling to work, a torch) shows its idle.
  const own = new Map(clipHeads(clips).map((h) => [h.name, h]));
  const heads: ClipHead[] = ARMY_CLIPS.filter((c) => kind === 'raiders' || !c.endsWith('-torch')).map((c) => own.get(c) ?? { ...own.get('idle')!, name: c });
  console.log(`${kind}: ${bones.length} bones, ${baked.reduce((n, c) => n + c.count, 0)} frames, ${bytes.length} bytes, ${file}`);
  who.forEach((f, i) => {
    const name = ARMY_FILES[kind][i]!;
    // One general, seen close: he keeps every triangle.
    const body = buildFighter(f, { rig: true }), lone = kind.startsWith('general');
    const bodies = [[name, lone ? corners(body, bones) : near(body, bones)]] as [string, ReturnType<typeof near>][];
    if (!lone) bodies.push([`${name}-far`, far(buildFighter(f, { rig: true, whole: true }), bones)]);
    for (const [n, cs] of bodies) {
      const p = pack(cs), size = writeBin(path.join(dir, `${n}.bin`), p, bones.length, heads, file);
      console.log(`  ${n}: ${p.index.length / 3} triangles, ${p.positions.length / 3} vertices, ${size} bytes`);
    }
  });
}
