// Bakes the crowd characters into Lanternfall's crowd format (tools/bake/crowdFile.ts):
// one merged geometry with vertex colours, two bone influences per vertex, and a bone-matrix
// texture holding every frame of the six clips. The renderer skins it on the GPU per instance
// (src/render/crowd.ts).
//
// 4c: no voxel copies (the voxel look draws these low-poly files), and the bone frames go in
// shared files: each unique frames block is written once as frames-<hash>.bin (Float16), and
// each crowd file's header names the one it uses.
//
//   node tools/bake-characters.ts             4b's cast (built in code): reference/baked-cast/
//                                             (the game's raiders, soldiers and general come from tools/bake-army.ts;
//                                             the 7g rider and the old-against-new pictures still use this cast)
//   node tools/bake-characters.ts --kaykit    M3's KayKit cast into reference/baked-kaykit/
//   node tools/bake-characters.ts --float     store the frames as Float32 (default Float16)
//
// Needs reference/quaternius/ (committed: the Ranger skeleton and the UAL clips); --kaykit needs
// reference/packs/kaykit-adventurers (gitignored).

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { MeshoptSimplifier } from 'meshoptimizer';
import { framesBytes, halfRoundTrip, writeCrowdFile, type Baked } from './bake/crowdFile.ts';
import { bakeKaykit, KAYKIT_BAKES } from './bake/kaykit.ts';
import { bakeQuaternius } from './bake/quaternius.ts';
import { CAST } from './bake/cast.ts';

// ---------- run ----------

await MeshoptSimplifier.ready;
const kaykit = process.argv.includes('--kaykit');
const half = !process.argv.includes('--float');
const OUT = kaykit ? 'reference/baked-kaykit' : 'reference/baked-cast';
fs.mkdirSync(OUT, { recursive: true });
/** Frames files written in this run (name → bytes). */
const written = new Map<string, number>();

/**
 * Largest distance (cm) any vertex moves, over every frame, when the frames are stored as Float16
 * instead of Float32 (two influences, as the GPU skins).
 */
function halfCheck(b: Baked): number {
  const h = halfRoundTrip(b.frames);
  const f = b.frames;
  const B = b.boneCount;
  const nf = f.length / 12 / B;
  const { positions: p, bones, weights } = b;
  let worst = 0;
  for (let fr = 0; fr < nf; fr++) {
    for (let i = 0; i < p.length / 3; i++) {
      let dx = 0;
      let dy = 0;
      let dz = 0;
      const x = p[i * 3]!;
      const y = p[i * 3 + 1]!;
      const z = p[i * 3 + 2]!;
      for (let c = 0; c < 2; c++) {
        const w = weights[i * 2 + c]! / 255;
        if (!w) continue;
        const o = (fr * B + bones[i * 2 + c]!) * 12;
        for (let r = 0; r < 3; r++) {
          const k = o + r * 4;
          const d = (h[k]! - f[k]!) * x + (h[k + 1]! - f[k + 1]!) * y + (h[k + 2]! - f[k + 2]!) * z + (h[k + 3]! - f[k + 3]!);
          if (r === 0) dx += d * w;
          else if (r === 1) dy += d * w;
          else dz += d * w;
        }
      }
      const e = Math.hypot(dx, dy, dz);
      if (e > worst) worst = e;
    }
  }
  return worst * 100;
}

function write(name: string, baked: Baked): string {
  const bytes = framesBytes(baked.frames, half);
  const file = `frames-${createHash('sha1').update(bytes).digest('hex').slice(0, 10)}.bin`;
  if (!written.has(file)) {
    fs.writeFileSync(path.join(OUT, file), bytes);
    written.set(file, bytes.byteLength);
  }
  const size = writeCrowdFile(path.join(OUT, `${name}.bin`), baked, { file, type: half ? 'half' : 'float' });
  const hc = half ? ` (Float16: vertices move at most ${halfCheck(baked).toFixed(3)} cm)` : '';
  return `${name.padEnd(12)} ${baked.positions.length / 3} verts, ${baked.index.length / 3} tris, ${baked.boneCount} bones, ${baked.frames.length / 12 / baked.boneCount} frames, ${(size / 1024).toFixed(0)} KB + ${file}${hc}`;
}

const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
if (kaykit) {
  for (const b of KAYKIT_BAKES) console.log(write(b.name, bakeKaykit(b)));
} else {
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

// A full bake owns the folder's frames files: remove the ones no crowd file uses any more.
// (A partial bake, --only, keeps them: the other characters still point at theirs.)
// 7g: animals bake separately (tools/bake-animals.ts), so a frames file any crowd file in the folder
// still names is kept too.
if (!only) {
  const named = new Set<string>();
  for (const f of fs.readdirSync(OUT)) {
    if (!f.endsWith('.bin') || f.startsWith('frames-')) continue;
    const buf = fs.readFileSync(path.join(OUT, f));
    const h = JSON.parse(buf.subarray(4, 4 + buf.readUInt32LE(0)).toString()) as { frames?: { file: string } };
    if (h.frames) named.add(h.frames.file);
  }
  for (const f of fs.readdirSync(OUT)) if (/^frames-[0-9a-f]+\.bin$/.test(f) && !written.has(f) && !named.has(f)) fs.rmSync(path.join(OUT, f));
}
let total = 0;
for (const f of fs.readdirSync(OUT)) total += fs.statSync(path.join(OUT, f)).size;
console.log(`frames files: ${written.size} written (${[...written.values()].map((n) => `${(n / 1024).toFixed(0)} KB`).join(', ')}); ${OUT} now ${(total / 1024 / 1024).toFixed(2)} MB`);
