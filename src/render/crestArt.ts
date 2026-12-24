// 9j: a crest as pixels: the pattern, then the symbol in the other dye (counterchanged, as heralds do,
// so it shows on any pattern) with a dark thread round it. Plain numbers, no browser: the town's flags,
// the shields, the menu's pictures and the check sheets all draw from here.

import { DYES, type Crest, type CrestSymbol } from '../sim/noble.ts';

type P2 = readonly [number, number];
/** A filled outline, or one cut back out of what's under it. Symbols fit -0.5 to 0.5, y up. */
interface Shape { p: readonly P2[]; cut?: boolean }

const oval = (x: number, y: number, rx: number, ry = rx, lean = 0, n = 18): P2[] => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2, [c, s] = [Math.cos(a) * rx, Math.sin(a) * ry];
  return [x + c * Math.cos(lean) - s * Math.sin(lean), y + c * Math.sin(lean) + s * Math.cos(lean)] as const;
});
const rect = (x0: number, y0: number, x1: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const bar = (a: P2, b: P2, w: number): P2[] => {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]), [nx, ny] = [(-(b[1] - a[1]) / d) * (w / 2), ((b[0] - a[0]) / d) * (w / 2)];
  return [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]];
};
const add = (...p: P2[][]): Shape[] => p.map((q) => ({ p: q }));
const cut = (...p: P2[][]): Shape[] => p.map((q) => ({ p: q, cut: true }));
const both = (f: (s: 1 | -1) => P2[]): P2[][] => [f(-1), f(1)];

const ART: Record<CrestSymbol, Shape[]> = {
  oak: [
    ...add([[-0.07, 0], [-0.08, -0.3], [-0.24, -0.48], [-0.08, -0.42], [0, -0.5], [0.08, -0.42], [0.24, -0.48], [0.08, -0.3], [0.07, 0]]),
    ...add(oval(0, 0.29, 0.21), oval(-0.24, 0.16, 0.19), oval(0.24, 0.16, 0.19), oval(-0.17, -0.03, 0.17), oval(0.17, -0.03, 0.17), oval(0, 0.1, 0.22)),
    ...cut(...both((s) => bar([0, -0.12], [s * 0.17, 0.05], 0.035))),
  ],
  tower: [
    ...add([[-0.25, -0.5], [0.25, -0.5], [0.21, 0.18], [0.31, 0.24], [0.31, 0.5], [0.17, 0.5], [0.17, 0.38], [0.07, 0.38], [0.07, 0.5], [-0.07, 0.5], [-0.07, 0.38], [-0.17, 0.38], [-0.17, 0.5], [-0.31, 0.5], [-0.31, 0.24], [-0.21, 0.18]]),
    ...cut([[-0.1, -0.5], [0.1, -0.5], [0.1, -0.24], [0.06, -0.16], [0, -0.12], [-0.06, -0.16], [-0.1, -0.24]], rect(-0.035, 0, 0.035, 0.15)),
  ],
  key: [
    ...add(oval(0, 0.28, 0.22), rect(-0.05, -0.5, 0.05, 0.12), rect(0, -0.5, 0.24, -0.4), rect(0, -0.32, 0.2, -0.22), rect(-0.11, 0, 0.11, 0.06)),
    ...cut(oval(0, 0.28, 0.11)),
  ],
  crown: [
    ...add([[-0.36, -0.2], [0.36, -0.2], [0.46, 0.22], [0.24, 0.02], [0, 0.36], [-0.24, 0.02], [-0.46, 0.22]], rect(-0.37, -0.38, 0.37, -0.24), oval(-0.445, 0.25, 0.065), oval(0.445, 0.25, 0.065), oval(0, 0.4, 0.08)),
    ...cut(oval(0, -0.05, 0.05, 0.07), oval(-0.21, -0.1, 0.035), oval(0.21, -0.1, 0.035)),
  ],
  paw: add(
    [[0, -0.42], [0.2, -0.45], [0.32, -0.3], [0.26, -0.1], [0.12, 0.04], [-0.12, 0.04], [-0.26, -0.1], [-0.32, -0.3], [-0.2, -0.45]],
    ...both((s) => oval(s * 0.38, 0.07, 0.085, 0.13, s * -0.35)), ...both((s) => oval(s * 0.145, 0.23, 0.095, 0.145, s * -0.1)),
    ...both((s) => [[s * 0.38, 0.17], [s * 0.5, 0.17], [s * 0.47, 0.34]]), ...both((s) => [[s * 0.1, 0.35], [s * 0.22, 0.35], [s * 0.19, 0.5]]),
  ),
  fish: [
    ...add([[-0.5, 0], [-0.4, 0.1], [-0.2, 0.19], [0.02, 0.18], [0.22, 0.07], [0.3, 0.03], [0.5, 0.22], [0.44, 0], [0.5, -0.22], [0.3, -0.03], [0.22, -0.07], [0.02, -0.18], [-0.2, -0.19], [-0.4, -0.1]], [[-0.18, 0.17], [-0.02, 0.32], [0.1, 0.27], [0.08, 0.13]], [[-0.12, -0.17], [0, -0.3], [0.06, -0.14]]),
    ...cut(oval(-0.35, 0.045, 0.033), bar([-0.24, 0.13], [-0.2, 0], 0.035), bar([-0.2, 0], [-0.24, -0.13], 0.035)),
  ],
  lantern: [
    ...add(oval(0, 0.4, 0.1), [[-0.24, 0.16], [0.24, 0.16], [0.08, 0.34], [-0.08, 0.34]], rect(-0.2, -0.36, 0.2, 0.18), rect(-0.27, -0.48, 0.27, -0.36)),
    ...cut(oval(0, 0.41, 0.05), rect(-0.13, -0.3, 0.13, 0.11)),
    ...add([[0, 0.08], [0.075, -0.09], [0.06, -0.2], [0, -0.25], [-0.06, -0.2], [-0.075, -0.09]]),
  ],
  sword: add([[0, 0.5], [0.065, 0.38], [0.06, -0.16], [-0.06, -0.16], [-0.065, 0.38]], [[-0.27, -0.13], [0.27, -0.13], [0.25, -0.23], [-0.25, -0.23]], rect(-0.04, -0.42, 0.04, -0.2), oval(0, -0.43, 0.075)),
  star: add(Array.from({ length: 12 }, (_, i): P2 => { const a = Math.PI / 2 + (i * Math.PI) / 6, r = i % 2 ? 0.2 : 0.5; return [Math.cos(a) * r, Math.sin(a) * r]; })),
  wheel: [
    ...add(oval(0, 0, 0.48, 0.48, 0, 30)), ...cut(oval(0, 0, 0.36, 0.36, 0, 30)),
    ...add(...[0, 1, 2, 3].map((k) => { const a = (k * Math.PI) / 4; return bar([Math.cos(a) * -0.4, Math.sin(a) * -0.4], [Math.cos(a) * 0.4, Math.sin(a) * 0.4], 0.075); }), oval(0, 0, 0.13)),
    ...cut(oval(0, 0, 0.05)),
  ],
  wheat: [
    ...add(...[-1, 0, 1].flatMap((k) => {
      const lean = k * 0.38, on = (t: number, d: number): P2 => [Math.sin(lean) * d + Math.cos(lean) * t, -0.36 + Math.cos(lean) * d - Math.sin(lean) * t];
      return [bar(on(0, -0.1), on(0, 0.6), 0.045), ...[0.4, 0.51, 0.62].flatMap((d) => both((s) => oval(...on(s * 0.062, d), 0.045, 0.085, -lean - s * 0.45, 10))), oval(...on(0, 0.76), 0.045, 0.09, -lean, 10)];
    })),
    ...add([[-0.14, -0.3], [0.14, -0.3], [0.12, -0.2], [-0.12, -0.2]], [[-0.03, -0.3], [-0.2, -0.5], [0.2, -0.5], [0.03, -0.3]]),
  ],
  raven: [
    ...add(
      [[-0.5, 0.27], [-0.33, 0.35], [-0.26, 0.44], [-0.13, 0.47], [-0.02, 0.4], [0.04, 0.26], [0.2, 0.12], [0.36, -0.08], [0.5, -0.36], [0.33, -0.28], [0.24, -0.31], [0.12, -0.22], [-0.04, -0.22], [-0.2, -0.12], [-0.28, 0.04], [-0.27, 0.2], [-0.33, 0.26]],
      bar([-0.08, -0.18], [-0.1, -0.46], 0.045), bar([0.05, -0.18], [0.05, -0.46], 0.045), bar([-0.24, -0.47], [-0.02, -0.47], 0.05), bar([-0.06, -0.47], [0.15, -0.47], 0.05),
    ),
    ...cut(oval(-0.2, 0.35, 0.03), bar([-0.06, 0.18], [0.2, -0.1], 0.03), bar([-0.1, 0.06], [0.1, -0.13], 0.03)),
  ],
};

function within(p: readonly P2[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[i]!, [bx, by] = p[j]!;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}
/** Is the symbol there at this point of its own square? */
export function symbolAt(k: CrestSymbol, x: number, y: number): boolean {
  let on = false;
  for (const s of ART[k]) if (on === !!s.cut && within(s.p, x, y)) on = !s.cut;
  return on;
}

/** A heater shield's own face (m): the bakes' (tools/people/army/weapons.ts `heater`, inside its rim). */
export const SHIELD_FACE = { half: 0.23, top: 0.256, foot: 0.344 } as const;
/** Width over height of the two drawings. */
export const ASPECT = { flag: 1.5, shield: (2 * SHIELD_FACE.half) / (SHIELD_FACE.top + SHIELD_FACE.foot) } as const;
export type Ground = keyof typeof ASPECT;

/** Where the symbol's middle lies (shares of the width and height), and its size (a share of the height). */
export function seat(c: Crest, on: Ground): [number, number, number] {
  const flag = on === 'flag';
  const point = flag && c.cut === 'pointed';
  const cx = point ? 0.34 : flag && c.cut !== 'square' ? 0.4 : 0.5;
  const big = flag ? (point ? 0.66 : 0.76) : 0.56;
  if (c.pattern === 'chevron') return [cx, point ? 0.38 : flag ? 0.33 : 0.27, point ? 0.42 : flag ? 0.5 : 0.4];
  if (c.pattern === 'stripes') return [cx, flag ? 0.5 : 0.42, flag ? 0.52 : 0.46];
  if (c.pattern === 'cross') return [cx, flag ? 0.5 : 0.42, flag ? 0.46 : 0.38];
  return [cx, flag ? 0.5 : 0.42, big];
}

/** Is the charge's dye there, by the pattern alone? u, v: shares of the width and the height, from the pole's (or left) top corner. */
function patternAt(c: Crest, on: Ground, u: number, v: number): boolean {
  const flag = on === 'flag', a = ASPECT[on], [cx, cy, size] = seat(c, on);
  const x = (u - cx) * a, y = v - (c.pattern === 'chevron' ? 0 : cy);
  switch (c.pattern) {
    case 'plain': return false;
    case 'halves': return x > 0;
    case 'quarters': return x > 0 !== y > 0;
    case 'stripes': return Math.abs(Math.abs(y) - (flag ? 0.37 : 0.31)) < 0.065;
    case 'chevron': { const d = y - ((flag ? 0.62 : 0.52) + Math.abs(x) * (flag ? 0.5 : 0.85)); return d > 0 && d < 0.2; }
    case 'cross': return Math.hypot(x, y) > size * 0.66 && (Math.abs(x) < 0.085 || Math.abs(y) < 0.085);
  }
}

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const THREAD = [31, 21, 18] as const;

/** The drawing, `h` pixels high: RGBA bytes, the top row first. */
export function drawCrest(c: Crest, on: Ground, h: number): { w: number; h: number; data: Uint8Array<ArrayBuffer> } {
  const w = Math.round(h * ASPECT[on]);
  const N = 2; // points a side to a pixel
  const [W, H] = [w * N, h * N];
  const [cx, cy, size] = seat(c, on);
  const mark = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = (((x + 0.5) / W - cx) * ASPECT[on]) / size, sy = (cy - (y + 0.5) / H) / size;
    if (Math.abs(sx) < 0.52 && Math.abs(sy) < 0.52 && symbolAt(c.symbol, sx, sy)) mark[y * W + x] = 1;
  }
  const r = Math.max(1, Math.round(H * 0.011));
  const near = (x: number, y: number): boolean => {
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 0.5 && mark[Math.min(H - 1, Math.max(0, y + j)) * W + Math.min(W - 1, Math.max(0, x + i))]) return true;
    return false;
  };
  const dyes = [rgb(DYES[c.field]), rgb(DYES[c.charge])] as const;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sum = [0, 0, 0];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const [px, py] = [x * N + i, y * N + j];
      const base = patternAt(c, on, (px + 0.5) / W, (py + 0.5) / H);
      const dye = mark[py * W + px] ? dyes[base ? 0 : 1] : near(px, py) ? THREAD : dyes[base ? 1 : 0];
      for (let k = 0; k < 3; k++) sum[k]! += dye[k]!;
    }
    data.set([sum[0]! / (N * N), sum[1]! / (N * N), sum[2]! / (N * N), 255], (y * w + x) * 4);
  }
  return { w, h, data };
}

/** How far the flag's cloth reaches at height `v` (0 top, 1 foot), as a share of its length, and how much of its height is left at length `u`. */
export function flagEnd(cut: Crest['cut'], v: number): number {
  if (cut === 'swallowtail') return 0.7 + 0.3 * Math.abs(2 * v - 1);
  if (cut === 'tongues') { const t = (v * 3) % 1; return v >= 1 ? 0.78 : 0.78 + 0.22 * (1 - Math.abs(2 * t - 1)); }
  return 1;
}
export const flagTall = (cut: Crest['cut'], u: number): number => (cut === 'pointed' ? Math.max(0.02, 1 - 0.98 * u ** 1.8) : 1);
/** The heights (0 to 1) where the end's outline turns, so the cloth is cut along them. */
export const FLAG_ROWS: Record<Crest['cut'], readonly number[]> = { square: [0, 1], pointed: [0, 1], swallowtail: [0, 0.5, 1], tongues: [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6, 1] };
