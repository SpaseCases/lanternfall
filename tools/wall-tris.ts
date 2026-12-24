// 11c: triangles in each stone wall model of the three looks (hidden faces left out, as the game draws them):
// all of it, and what shows new and at each step of damage.
//
//   node tools/wall-tris.ts [--log]

import type { Model } from '../src/render/city/buildings.ts';
import { wallModels, type LogLook, type StoneLook } from '../src/render/city/wallLooks.ts';
import { partsAtWear } from '../src/render/city/wearing.ts';
import { visibleGeometry } from '../src/render/hidden.ts';
import type { Part } from '../src/render/props.ts';

const log = process.argv.includes('--log');
const tris = (p: Part[]): number => visibleGeometry(p).getAttribute('position').count / 3;
for (const k of ['A', 'B', 'C'] as const) {
  for (const [name, m] of Object.entries(wallModels(k as StoneLook, k as LogLook)) as [string, Model][]) {
    if (/^palisade|Timber|Lookout/.test(name) !== log) continue;
    console.log(`${k} ${name.padEnd(14)} drawn ${tris([...m.parts, ...(m.worn ?? [])])}  shows ${[0, 0.3, 0.6, 0.9].map((w) => tris(partsAtWear(m, w))).join(' ')}`);
  }
}
