// Bakes the crowd characters into Lanternfall's crowd format (tools/bake/crowdFile.ts):
// one merged geometry with vertex colours, two bone influences per vertex, and a bone-matrix
// texture holding every frame of the six clips. The renderer skins it on the GPU per instance
// (src/render/crowd.ts). A voxelized copy <name>-voxel.bin rides the same bones.
//
//   node tools/bake-characters.ts             the M3b cast (Quaternius, CC0): public/units/
//   node tools/bake-characters.ts --kaykit    M3's KayKit cast into reference/baked-kaykit/
//
// Needs reference/quaternius/ (committed: the Ranger skeleton and the UAL clips); --kaykit needs
// reference/packs/kaykit-adventurers (gitignored).

import fs from 'node:fs';
import path from 'node:path';
import { MeshoptSimplifier } from 'meshoptimizer';
import { voxelize, writeCrowdFile, type Baked } from './bake/crowdFile.ts';
import { bakeKaykit, KAYKIT_BAKES } from './bake/kaykit.ts';
import { bakeQuaternius } from './bake/quaternius.ts';
import { CAST } from './bake/cast.ts';

// ---------- run ----------

await MeshoptSimplifier.ready;
const kaykit = process.argv.includes('--kaykit');
const OUT = kaykit ? 'reference/baked-kaykit' : 'public/units';
fs.mkdirSync(OUT, { recursive: true });

function write(name: string, baked: Baked): string {
  const size = writeCrowdFile(path.join(OUT, `${name}.bin`), baked);
  const vox = voxelize(baked);
  const vs = writeCrowdFile(path.join(OUT, `${name}-voxel.bin`), vox);
  return `${name.padEnd(12)} ${baked.positions.length / 3} verts, ${baked.index.length / 3} tris, ${baked.boneCount} bones, ${baked.frames.length / 12 / baked.boneCount} frames, ${(size / 1024).toFixed(0)} KB | voxel ${vox.index.length / 3} tris, ${(vs / 1024).toFixed(0)} KB`;
}

if (kaykit) {
  for (const b of KAYKIT_BAKES) console.log(write(b.name, bakeKaykit(b)));
} else {
  const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
  // Preview flags (with --only): --clips=idle:Sword_Idle,run:Sprint_Loop  --as=_preview (another file name).
  const clipArg = process.argv.find((a) => a.startsWith('--clips='))?.slice(8);
  const as = process.argv.find((a) => a.startsWith('--as='))?.slice(5);
  for (const b0 of CAST) {
    if (only && b0.name !== only) continue;
    const b = clipArg ? { ...b0, clips: { ...b0.clips, ...Object.fromEntries(clipArg.split(',').map((kv) => kv.split(':'))) } } : b0;
    const r = bakeQuaternius(b);
    console.log(write(as ?? b.name, r.baked));
    console.log(`  parts: ${r.parts.length > 12 ? `${r.parts.length} pieces, ${r.parts.reduce((n, p) => n + p.to, 0)} tris` : r.parts.map((p) => `${p.node.replace(/^Male_(Ranger|Peasant)_/, '')} ${p.from}→${p.to}`).join(', ')}`);
    if (r.torchTip) console.log(`  torch tip (model space, run + chop average): [${r.torchTip.join(', ')}]  → TORCH_TIP in src/render/unitView.ts`);
    console.log(`  skin check (2 vs 4 influences, 3 frames per clip): median ${r.skinCheck.medianCm.toFixed(2)} cm, max ${r.skinCheck.maxCm.toFixed(2)} cm (${r.skinCheck.worstClip})`);
  }
}
