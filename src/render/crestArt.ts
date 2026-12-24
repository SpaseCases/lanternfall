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
/** Width over height of the two drawings. (11: flags were 1.5, and the view from above, which takes a third off anything upright, made them look pulled long.) */
export const ASPECT = { flag: 1.25, shield: (2 * SHIELD_FACE.half) / (SHIELD_FACE.top + SHIELD_FACE.foot) } as const;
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
function patternAt(c: Crest, on: Ground, [cx, cy, size]: readonly [number, number, number], u: number, v: number): boolean {
  const flag = on === 'flag', a = ASPECT[on];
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

/** Fills a symbol into a grid of W × H points: its middle at (cx, cy) and `size` high, all as shares of the height (cx in heights too). The same sum as `symbolAt`, a row at a time. */
function stamp(k: CrestSymbol, mark: Uint8Array, W: number, H: number, cx: number, cy: number, size: number): void {
  for (const s of ART[k]) {
    const pts = s.p.map(([x, y]) => [(cx + x * size) * H - 0.5, (cy - y * size) * H - 0.5] as const);
    const ys = pts.map((q) => q[1]);
    for (let y = Math.max(0, Math.ceil(Math.min(...ys))); y <= Math.min(H - 1, Math.floor(Math.max(...ys))); y++) {
      const xs: number[] = [];
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [ax, ay] = pts[i]!, [bx, by] = pts[j]!;
        if (ay > y !== by > y) xs.push(((bx - ax) * (y - ay)) / (by - ay) + ax);
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.max(0, Math.ceil(xs[i]!)); x <= Math.min(W - 1, Math.floor(xs[i + 1]!)); x++) mark[y * W + x] = s.cut ? 0 : 1;
    }
  }
}

/** How much larger the symbol is in a small drawing: as far as its pattern leaves it room. */
const BOLDER: Record<Crest['pattern'], number> = { plain: 1.16, halves: 1.16, quarters: 1.16, stripes: 1, chevron: 1.05, cross: 1.35 };
/** The drawing, `h` pixels high: RGBA bytes, the top row first. `small`: for the few pixels a flag far off covers: the symbol larger and without its thread, and every pixel one of the dyes, never a mixture of them. */
export function drawCrest(c: Crest, on: Ground, h: number, o: { w?: number; small?: boolean } = {}): { w: number; h: number; data: Uint8Array<ArrayBuffer> } {
  const w = o.w ?? Math.round(h * ASPECT[on]);
  const N = o.small ? 6 : 2; // points a side to a pixel
  const [W, H] = [w * N, h * N];
  const [cx, cy, seated] = seat(c, on);
  const size = o.small ? seated * BOLDER[c.pattern] : seated, seats = [cx, cy, size] as const;
  const mark = new Uint8Array(W * H);
  stamp(c.symbol, mark, W, H, cx * (W / H), cy, size);
  // The thread: a round pen drawn along the symbol's edge.
  const r = Math.max(1, Math.round(H * 0.011));
  const thread = new Uint8Array(W * H);
  if (!o.small) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!mark[i] || (x > 0 && x < W - 1 && y > 0 && y < H - 1 && mark[i - 1] && mark[i + 1] && mark[i - W] && mark[i + W])) continue;
    for (let b = Math.max(0, y - r); b <= Math.min(H - 1, y + r); b++) for (let a = Math.max(0, x - r); a <= Math.min(W - 1, x + r); a++) if ((a - x) ** 2 + (b - y) ** 2 <= r * r + 0.5) thread[b * W + a] = 1;
  }
  const inks = [rgb(DYES[c.field]), rgb(DYES[c.charge]), THREAD] as const;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n: [number, number, number] = [0, 0, 0];
    let [there, under] = [0, 0];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const [px, py] = [x * N + i, y * N + j];
      const base = patternAt(c, on, seats, (px + 0.5) / W, (py + 0.5) / H) ? 1 : 0;
      const hit = mark[py * W + px]!;
      there += hit;
      under += base;
      n[hit ? 1 - base : thread[py * W + px] ? 2 : base]!++;
    }
    if (o.small) {
      // A pixel a third covered by the symbol shows it, or a key's shank and a paw's toes would be lost.
      const charge = under * 2 >= N * N !== there * 3 >= N * N;
      [n[0], n[1]] = charge ? [0, N * N] : [N * N, 0];
    }
    for (let k = 0; k < 3; k++) data[(y * w + x) * 4 + k] = (n[0]! * inks[0][k]! + n[1]! * inks[1][k]! + n[2]! * inks[2][k]!) / (N * N);
    data[(y * w + x) * 4 + 3] = 255;
  }
  return { w, h, data };
}

/** Below this many pixels high a drawing is made by `small`. */
export const SMALL = 40;
/** The drawing and every smaller size of it down to one pixel, each drawn afresh: averaging the big one down (what the graphics card does by itself) smears a crest into one muddy colour. */
export function crestSizes(c: Crest, on: Ground, h: number): { width: number; height: number; data: Uint8Array<ArrayBuffer> }[] {
  const out: { width: number; height: number; data: Uint8Array<ArrayBuffer> }[] = [];
  for (let [w, k] = [Math.round(h * ASPECT[on]), h]; ; [w, k] = [Math.max(1, w >> 1), Math.max(1, k >> 1)]) {
    out.push({ width: w, height: k, data: drawCrest(c, on, k, { w, small: k <= SMALL }).data });
    if (w === 1 && k === 1) return out;
  }
}

/** How far the flag's cloth reaches at height `v` (0 top, 1 foot), as a share of its length, and how much of its height is left at length `u`. */
export function flagEnd(cut: Crest['cut'], v: number): number {
  if (cut === 'swallowtail') return 0.7 + 0.3 * Math.abs(2 * v - 1);
  if (cut === 'tongues') { const t = (v * 3) % 1; return v >= 1 ? 0.78 : 0.78 + 0.22 * (1 - Math.abs(2 * t - 1)); }
  return 1;
}
export const flagTall = (cut: Crest['cut'], u: number): number => (cut === 'pointed' ? Math.max(0.02, 1 - 0.98 * u ** 1.8) : 1);
/** The heights (0 to 1) where the end's outline turns, so the cloth is cut along them. */
export const FLAG_ROWS: Record<Crest['cut'], readonly number[]> = { square: [0, 1 / 3, 2 / 3, 1], pointed: [0, 1 / 3, 2 / 3, 1], swallowtail: [0, 0.25, 0.5, 0.75, 1], tongues: [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6, 1] };
