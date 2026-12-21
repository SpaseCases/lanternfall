// 7b: B's identity check. A full bake and the weapon sheets against the sums in
// milestones/7b-baseline/ (units.sha256, weapon-preview.sha256). PASS when every file matches.
//   node tools/baseline-check.ts
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = 'milestones/7b-baseline';
const sums = (file: string): Map<string, string> => new Map(fs.readFileSync(path.join(BASE, file), 'utf8').trim().split(/\r?\n/).map((l) => { const [h, n] = l.split(/\s+\*?/); return [n!.replace(/^\*/, ''), h!]; }));
const hash = (f: string): string => createHash('sha256').update(fs.readFileSync(f)).digest('hex');

function compare(label: string, want: Map<string, string>, dir: string, files: string[]): number {
  let bad = 0;
  for (const [n, h] of want) {
    const f = path.join(dir, n);
    if (!fs.existsSync(f)) { console.log(`  ${label}: ${n} missing`); bad++; }
    else if (hash(f) !== h) { console.log(`  ${label}: ${n} differs`); bad++; }
  }
  for (const n of files) if (!want.has(n)) { console.log(`  ${label}: ${n} is new`); bad++; }
  console.log(`${label}: ${want.size - bad}/${want.size} match`);
  return bad;
}

execFileSync(process.execPath, ['tools/bake-characters.ts'], { stdio: 'ignore' });
// The villagers have a bake of their own (tools/bake-villagers.ts, checked by test/villagers.test.ts).
const own = new Set(fs.readdirSync('public/units').filter((f) => f.startsWith('villager-')).flatMap((f) => { const b = fs.readFileSync(path.join('public/units', f)); return [f, (JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()) as { frames: { file: string } }).frames.file]; }));
let bad = compare('units', sums('units.sha256'), 'public/units', fs.readdirSync('public/units').filter((f) => !own.has(f)));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wp-'));
execFileSync(process.execPath, ['tools/weapon-preview.ts', tmp], { stdio: 'ignore' });
bad += compare('weapon sheets', sums('weapon-preview.sha256'), tmp, fs.readdirSync(tmp).filter((f) => f.endsWith('.png')));
fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? 'FAIL' : 'PASS');
process.exitCode = bad ? 1 : 0;
