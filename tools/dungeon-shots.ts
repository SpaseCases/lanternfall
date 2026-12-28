// 34: the warlords as prisoners, without the game: each at the gate and in his cell, one sheet, by a headless Chrome of its own.
// node tools/dungeon-shots.ts <out.png>

import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LORD_IDS } from '../src/sim/config.ts';
import { cellSvg, gateSvg } from '../src/ui/dungeonArt.ts';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out = resolve(process.argv[2] ?? 'dungeon.png');
const work = mkdtempSync(join(tmpdir(), 'dungeon-'));
const page = join(work, 'page.html');
const pictures = [...LORD_IDS.map((l) => gateSvg(l)), ...LORD_IDS.map((l, i) => cellSvg(l, 2 + i, Math.min(i, 2) as 0 | 1 | 2))];
writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#edd79c;width:1640px;display:grid;grid-template-columns:repeat(4,1fr)}img{width:400px;margin:5px}</style>${pictures.map((s) => `<img src="data:image/svg+xml,${encodeURIComponent(s).replace(/'/g, '%27')}">`).join('')}`);
execFileSync(CHROME, ['--headless=new', `--user-data-dir=${join(work, 'profile')}`, '--no-first-run', '--hide-scrollbars', '--window-size=1640,890', '--virtual-time-budget=4000', `--screenshot=${out}`, pathToFileURL(page).href], { timeout: 60_000, stdio: 'ignore' });
console.log(out);
