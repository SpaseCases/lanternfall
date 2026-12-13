// Makes a self-contained picker.html from a shot folder's index.html: every image the page
// names ("...jpeg" inside quotes, relative to the folder) is inlined as a data URI, so the one
// file can be sent or opened anywhere. Usage: node tools/make-picker.ts milestones/3b-shots
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'milestones/3-looks';
const html = readFileSync(join(dir, 'index.html'), 'utf8');
const names = new Set<string>();
// Literal file names, plus the ones built from the page's shot lists.
for (const m of html.matchAll(/['"`]([\w./-]+\.jpeg)['"`]/g)) names.add(m[1]!);
const shots = ['day-overhead', 'day-street', 'night-overhead', 'night-street'];
const looks = html.includes("'../3-looks/'") ? ['pixel-fine-'] : ['lowpoly-', 'pixel-', 'pixel-fine-', 'voxel-'];
for (const l of looks) for (const s of shots) {
  names.add(`${l}${s}.jpeg`);
  if (html.includes("'../3-looks/'")) names.add(`../3-looks/${l}${s}.jpeg`);
}
const img: Record<string, string> = {};
for (const n of names) {
  try {
    img[n] = 'data:image/jpeg;base64,' + readFileSync(join(dir, n)).toString('base64');
  } catch {
    /* a name the page never loads */
  }
}
// Every <img src="...${...}..."> the page builds is looked up in IMG by its built name.
const out = html.replace('<script>', `<script>\n  const IMG=${JSON.stringify(img)};`).replace(/<img src="([^"]*\$\{[^"]*)"/g, (_m, t: string) => '<img src="${IMG[`' + t + '`]}"');
writeFileSync(join(dir, 'picker.html'), out);
console.log(`${join(dir, 'picker.html')}: ${Object.keys(img).length} images, ${(out.length / 1e6).toFixed(1)} MB`);
