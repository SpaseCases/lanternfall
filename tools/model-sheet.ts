/**
 * Milestone 11: many models side by side under one light, as the player sees them (from above at an angle), with their
 * names under them, to find the ones that look weaker than the rest. Pictures go in an HTML page; a headless Chrome
 * turns that into one PNG (labels need a font, which the software renderer hasn't got).
 *
 *   node tools/model-sheet.ts <out.png> <id,id,...> [--cols=4] [--size=360] [--pitch=30] [--yaw=35] [--mark=id,id] [--title=...]
 *   `id=words` puts words after the name; --mark frames those ids in red.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as THREE from 'three';
import { buildShot, render, visibleBox } from './asset-shot.ts';
import { writePng } from './weapon-preview.ts';

const args = process.argv.slice(2);
const opt = (k: string, d: string): string => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const [out, list] = args.filter((a) => !a.startsWith('--'));
if (!out || !list) throw new Error('usage: model-sheet.ts <out.png> <id,id,...>');
const cols = Number(opt('cols', '4'));
const size = Number(opt('size', '360'));
const pitch = Number(opt('pitch', '30'));
const yaw = Number(opt('yaw', '35'));
const marked = new Set(opt('mark', '').split(',').filter(Boolean));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'model-sheet-'));
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const ids = list.split(',');
const cells: string[] = [];
for (const [i, item] of ids.entries()) {
  const id = item.replace(/=.*/, '');
  const words = item.includes('=') ? item.slice(item.indexOf('=') + 1) : '';
  const shot = await buildShot(id, {});
  const box = visibleBox(shot.root);
  const c = box.getCenter(new THREE.Vector3());
  const r = box.getSize(new THREE.Vector3()).length() / 2;
  const img = render(shot, 1, size, [[yaw, pitch, (r / Math.tan((20 * Math.PI) / 180)) * 0.92, c.x, c.y, c.z]]);
  writePng(path.join(tmp, `${i}.png`), img.w, img.h, img.px);
  cells.push(`<figure class="${marked.has(id) ? 'mark' : ''}"><img src="${i}.png"><figcaption><b>${esc(id)}</b> ${esc(words)} <i>${shot.tris} tris</i></figcaption></figure>`);
}
const title = opt('title', '');
fs.writeFileSync(path.join(tmp, 'i.html'), `<!doctype html><meta charset=utf-8><style>body{margin:8px;background:#fff;font:15px system-ui}h1{font-size:22px;margin:4px 6px 8px}main{display:grid;grid-template-columns:repeat(${cols},${size}px);gap:8px}figure{margin:0;border:4px solid #ddd}figure.mark{border-color:#d22}img{display:block;width:100%}figcaption{padding:3px 6px;height:20px;overflow:hidden;white-space:nowrap}i{color:#888;font-size:12px}</style>${title ? `<h1>${esc(title)}</h1>` : ''}<main>${cells.join('')}</main>`);
const rows = Math.ceil(ids.length / cols);
const file = path.resolve(out);
fs.mkdirSync(path.dirname(file), { recursive: true });
const chrome = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${path.join(tmp, 'profile')}`, `--screenshot=${file}`, `--window-size=${cols * (size + 16) + 16},${rows * (size + 42) + (title ? 60 : 24)}`, `file:///${tmp.replaceAll('\\', '/')}/i.html`], { stdio: 'ignore' });
fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
console.log(file);
