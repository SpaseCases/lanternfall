// 27: the opening's pictures as still JPEG-size PNGs, drawn by a headless Chrome of its own (no game, no server).
// node tools/opening-shots.ts <out folder> [picture numbers, e.g. 1,4]

import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { HOUSE_CREST } from '../src/sim/noble.ts';
import { crestPixels } from '../src/ui/crestPixels.ts';
import { layerSvg, PICTURES, type Box } from '../src/ui/openingArt.ts';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out = resolve(process.argv[2] ?? 'opening-shots');
const only = process.argv[3]?.split(',').map(Number);
mkdirSync(out, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'opening-'));
const font = readFileSync('src/ui/fonts/grenze-gotisch.woff2').toString('base64');
const at = ([x, y, w, h]: Box): string => `position:absolute;left:${x / 16}%;top:${y / 9}%;width:${w / 16}%;height:${h / 9}%`;
const run = promisify(execFile);
async function shoot(i: number): Promise<void> {
  const p = PICTURES[i]!;
  const f = crestPixels(HOUSE_CREST.river, 'flag', 48);
  const flag = p.flag ? `<canvas id="f" width="${f.w}" height="${f.h}" style="${at(p.flag)};image-rendering:pixelated"></canvas><script>document.getElementById('f').getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(${JSON.stringify([...f.data])}),${f.w},${f.h}),0,0)</script>` : '';
  const page = join(work, `${i + 1}.html`);
  writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:T;src:url(data:font/woff2;base64,${font})}body{margin:0;overflow:hidden;background:${p.sky};width:1280px;height:720px;position:relative}</style>`
    + p.layers.map((l) => `<img style="${at(l.box)}" src="data:image/svg+xml,${encodeURIComponent(layerSvg(l)).replace(/'/g, '%27')}">`).join('') + flag
    + `<div style="position:absolute;left:0;right:0;bottom:24px;text-align:center;font:34px T;color:#f3e6c4;text-shadow:0 2px 4px #000,0 0 12px #000">${p.words}</div>`);
  await run(CHROME, ['--headless=new', `--user-data-dir=${join(work, `profile-${i}`)}`, '--no-first-run', '--hide-scrollbars', '--window-size=1280,720', '--virtual-time-budget=3000', `--screenshot=${join(out, `${i + 1}.png`)}`, pathToFileURL(page).href], { timeout: 60_000 });
  console.log(join(out, `${i + 1}.png`));
}
// Three at a time, each Chrome with a profile of its own.
const todo = PICTURES.map((_, i) => i).filter((i) => !only || only.includes(i + 1));
await Promise.all([0, 1, 2].map(async () => { for (let i = todo.shift(); i !== undefined; i = todo.shift()) await shoot(i); }));
