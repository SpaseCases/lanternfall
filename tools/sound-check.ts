// M12: hears for us, as far as numbers can. Makes every sound as the game does (draws it, or cuts it from the recordings), writes it as a WAV, prints
// how loud, how bright and how shrill it is, and draws pictures of them (time across, pitch up).
//   node tools/sound-check.ts [outDir] [--only=clash,bow] [--clips]
// "above 3k": the share of the heard energy above 3 kHz. "shrill": how far one steady tone above 1.5 kHz stands
// out over the rest (dB below the whole; near 0 is a whistle): the "synthy" sound the owner doesn't want.

import fs from 'node:fs';
import path from 'node:path';
import { LOOP, make, RECORDED, RECORDED_LOOP, SHOT, type Made } from '../src/audio/bank.ts';
import type { DrawnLoop } from '../src/audio/loops.ts';
import type { DrawnId } from '../src/audio/shots.ts';
import { heard, loudness, peak, type Buf } from '../src/audio/dsp.ts';
import { writePng } from './png.ts';

export function writeWav(file: string, channels: Buf[], rate: number): void {
  const n = channels[0]!.length, c = channels.length, b = Buffer.alloc(44 + n * c * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * c * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(c, 22); b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * c * 2, 28); b.writeUInt16LE(c * 2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * c * 2, 40);
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, channels[k]![i]!)) * 32767), 44 + (i * c + k) * 2);
  fs.writeFileSync(file, b);
}

/** Power per frequency bin of one windowed stretch (radix-2). */
export function spectrum(b: Buf, from: number, n: number): Float64Array {
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let j = 0;
    for (let k = 1, m = i; k < n; k <<= 1, m >>= 1) j = (j << 1) | (m & 1);
    re[j] = (b[from + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
  }
  for (let len = 2; len <= n; len <<= 1) for (let k = 0; k < len / 2; k++) {
    const c = Math.cos((-2 * Math.PI * k) / len), s = Math.sin((-2 * Math.PI * k) / len);
    for (let i = k; i < n; i += len) {
      const j = i + len / 2, x = re[j]! * c - im[j]! * s, y = re[j]! * s + im[j]! * c;
      re[j] = re[i]! - x; im[j] = im[i]! - y; re[i]! += x; im[i]! += y;
    }
  }
  return new Float64Array(n / 2).map((_, i) => re[i]! ** 2 + im[i]! ** 2);
}
export function measure(b: Buf, sr: number): { above3k: number; centre: number; shrill: number } {
  const a = heard(b, sr), n = 2048, sum = new Float64Array(n / 2);
  for (let f = 0; f === 0 || f + n <= a.length; f += n / 2) spectrum(a, f, n).forEach((v, i) => (sum[i]! += v));
  const total = sum.reduce((s, v) => s + v, 0) || 1, bin = sr / n;
  let high = 0, mid = 0, tone = 0;
  sum.forEach((v, i) => {
    if (i * bin > 3000) high += v;
    mid += v * i * bin;
    if (i * bin > 1500 && i > 6 && i < n / 2 - 6) tone = Math.max(tone, sum[i - 1]! + v + sum[i + 1]! - (1.5 * (sum[i - 5]! + sum[i - 4]! + sum[i + 4]! + sum[i + 5]!)) / 2);
  });
  return { above3k: high / total, centre: mid / total, shrill: 10 * Math.log10(tone / total + 1e-9) };
}

function picture(file: string, all: { name: string; b: Buf; sr: number }[]): void {
  const W = 300, H = 130, cols = 5, rows = Math.ceil(all.length / cols), rgb = new Uint8Array(W * cols * H * rows * 3);
  all.forEach(({ b, sr }, k) => {
    const x0 = (k % cols) * W, y0 = Math.floor(k / cols) * H, n = 1024;
    for (let x = 0; x < W - 4; x++) {
      const p = spectrum(b, Math.floor((x / (W - 4)) * Math.max(1, b.length - n)), n);
      for (let y = 0; y < H - 4; y++) {
        const f = 50 * (8000 / 50) ** (1 - y / (H - 4)); // 50 Hz at the foot, 8 kHz at the top
        const v = 10 * Math.log10(p[Math.min(n / 2 - 1, Math.round((f * n) / sr))]! + 1e-9);
        const g = Math.max(0, Math.min(1, (v + 45) / 60)), i = ((y0 + y) * W * cols + x0 + x) * 3;
        rgb[i] = 255 * Math.min(1, g * 1.8); rgb[i + 1] = 255 * Math.max(0, g * 1.6 - 0.5); rgb[i + 2] = 90 * Math.sin(g * Math.PI) + 200 * Math.max(0, g - 0.8);
        if (Math.abs(f - 1000) < 12 || Math.abs(f - 3000) < 35) rgb[i + 2] = 160;
      }
    }
  });
  writePng(file, W * cols, H * rows, rgb);
}

if (import.meta.main) {
  const args = process.argv.slice(2), out = args.find((a) => !a.startsWith('--')) ?? 'milestones/12-wavs';
  const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
  fs.mkdirSync(out, { recursive: true });
  // Loaded here, not above: it starts a hidden Chrome to read the recordings, which the tests don't need.
  const { clips, recorded } = await import('./sound-clips.ts');
  interface Row { kind: string; id: string; want: number; make(): Made }
  const cut = (id: Parameters<typeof recorded>[0]) => (): Made => ({ rate: 32000, channels: [recorded(id, 0)] });
  const orders: Row[] = [
    ...(Object.keys(SHOT) as DrawnId[]).map((id) => ({ kind: 'shot', id, want: SHOT[id][0], make: () => make({ kind: 'shot', id, take: 0 }) })),
    ...(Object.keys(LOOP) as DrawnLoop[]).map((id) => ({ kind: 'loop', id, want: LOOP[id], make: () => make({ kind: 'loop', id }) })),
    ...(Object.keys(RECORDED) as (keyof typeof RECORDED)[]).map((id) => ({ kind: 'shot', id, want: RECORDED[id], make: cut(id) })),
    ...(Object.keys(RECORDED_LOOP) as (keyof typeof RECORDED_LOOP)[]).map((id) => ({ kind: 'loop', id, want: RECORDED_LOOP[id], make: cut(id) })),
  ].filter((o) => (only ? only.includes(o.id) : !args.includes('--clips')));
  const drawn = orders.map((o) => {
    const t = performance.now(), m = o.make(), ms = performance.now() - t, b = m.channels[0]!;
    writeWav(path.join(out, `${o.kind}-${o.id}.wav`), m.channels, m.rate);
    const { want } = o;
    const is = loudness(b, m.rate, o.kind !== 'shot'), x = measure(b, m.rate);
    const odd = [Math.abs(is - want) > 1.5 && 'LEVEL', x.above3k > 0.15 && 'BRIGHT', x.shrill > -10 && 'SHRILL'].filter(Boolean).join(' ');
    console.log(`${o.id.padEnd(11)} ${(b.length / m.rate).toFixed(1).padStart(5)} s  ${is.toFixed(1).padStart(6)} dBA (want ${want})  peak ${peak(b).toFixed(2)}  above 3k ${(100 * x.above3k).toFixed(1).padStart(4)}%  centre ${x.centre.toFixed(0).padStart(4)} Hz  shrill ${x.shrill.toFixed(0).padStart(4)}  ${ms.toFixed(0).padStart(5)} ms ${odd}`);
    return { name: o.id, b, sr: m.rate };
  });
  if (drawn.length) picture(path.join(out, 'pictures.png'), drawn);
  if (args.includes('--clips')) for (const c of await clips()) { writeWav(path.join(out, `${c.name}.wav`), c.channels, c.rate); console.log(`${c.name}.wav  ${(c.channels[0]!.length / c.rate).toFixed(0)} s  ${loudness(c.channels[0]!, c.rate, true).toFixed(1)} dBA  peak ${Math.max(...c.channels.map(peak)).toFixed(2)}`); }
}
