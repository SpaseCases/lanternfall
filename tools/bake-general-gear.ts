// Writes the general's first-person pieces (tools/people/army/ownEyes.ts) to src/data/generalGear.ts,
// which src/render/general/viewModel.ts draws. No packages, about 5 seconds.
//
//   node tools/bake-general-gear.ts [out=src/data/generalGear.ts]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHIELD_GRIP } from '../src/data/generalHold.ts';
import type { V3 } from './people/mesh.ts';
import { ownEyes, type Piece } from './people/army/ownEyes.ts';
import { LIMB_NOCK } from './people/army/weapons.ts';

/** One corner: place (int16 × 3, in 1/32767 of `size`), normal (int8 × 3), colour (square-root coded, uint8 × 3). */
const CORNER = 12;
export function pack(p: Piece): { size: number; v: string; i: string } {
  const size = p.pos.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
  const n = p.pos.length / 3, at = new Map<string, number>(), rows: Buffer[] = [], idx = new Uint16Array(n);
  for (let c = 0; c < n; c++) {
    const b = Buffer.alloc(CORNER);
    for (let k = 0; k < 3; k++) {
      b.writeInt16LE(Math.round((p.pos[c * 3 + k]! / size) * 32767), k * 2);
      b.writeInt8(Math.round(p.nor[c * 3 + k]! * 127), 6 + k);
      b.writeUInt8(Math.round(Math.sqrt(Math.min(1, Math.max(0, p.col[c * 3 + k]!))) * 255), 9 + k);
    }
    const key = b.toString('latin1');
    let j = at.get(key);
    if (j === undefined) { j = rows.length; at.set(key, j); rows.push(b); }
    idx[c] = j;
  }
  return { size, v: Buffer.concat(rows).toString('base64'), i: Buffer.from(idx.buffer).toString('base64') };
}
export function source(): string {
  const { pieces, wrists, fingers } = ownEyes((w: V3) => ({ bar: SHIELD_GRIP.bar, strap: SHIELD_GRIP.strap, half: SHIELD_GRIP.half, r: SHIELD_GRIP.r, back: SHIELD_GRIP.back, armZ: SHIELD_GRIP.bar[2] - Math.abs(w[0]), armU: w[1] }));
  const r4 = (x: number): number => Math.round(x * 1e4) / 1e4;
  return `// Written by tools/bake-general-gear.ts from tools/people/army/ownEyes.ts: do not edit by hand.
// The general's first-person pieces, read by src/render/general/gearMesh.ts.

/** Where each fist's wrist is, in the hand's space (a right hand's back +X; a left's -X). */
export const WRISTS: Record<string, [number, number, number]> = {
${Object.entries(wrists).map(([k, w]) => `  '${k}': [${w.map(r4).join(', ')}],`).join('\n')}
};
/** The drawing fingers' heights in the hand, index first (each piece is about its own middle). */
export const FINGERS = [${fingers.map(r4).join(', ')}];
/** Where the string meets the upper limb, in the bow's space (the lower limb mirrors it). */
export const BOW_NOCK: [number, number, number] = [0, ${LIMB_NOCK[1]}, ${-LIMB_NOCK[0]}];
export interface Packed { size: number; v: string; i: string }
export const GEAR: Record<string, Packed> = {
${Object.entries(pieces).map(([k, p]) => { const q = pack(p); return `  '${k}': { size: ${q.size}, v: '${q.v}', i: '${q.i}' },`; }).join('\n')}
};
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = process.argv[2] ?? 'src/data/generalGear.ts';
  const s = source();
  fs.writeFileSync(out, s);
  for (const m of s.matchAll(/^ {2}'([\w-]+)': \{ size: ([\d.]+), v: '([^']*)', i: '([^']*)'/gm)) console.log(m[1]!.padEnd(16), String(Buffer.from(m[4]!, 'base64').length / 6).padStart(5), 'triangles, reach', Number(m[2]).toFixed(3), 'm');
  console.log(`${out}: ${(s.length / 1024).toFixed(0)} KB`);
}
