// How far the overhead camera may zoom out, how low it may tilt and how far it may pan at each
// zoom. Pure (no DOM), so tools/rim-check.ts can check them against the land over seeds.

/**
 * 6d (owner's pick): out far enough to see the whole 768 m valley (150 before). 7e: 850 → 720
 * once the land past the mountains was cut back (owner: "Pull"), then 500 (owner: "Make it so you
 * can't zoom out to see outside the mountain border"): from 540 m, looking down from over the
 * valley's middle, nearly all of the valley fits the screen and nothing past the ridge does.
 */
export const MAX_DIST = 500;

/**
 * 7e: zoom (m) → how far inside the valley's edge the look-at point must stay (m; negative: it may
 * go that far past it) and the lowest tilt (rad). Found by search and checked over seeds by
 * `tools/rim-check.ts --camera`: once the camera is above the mountain tops (90 m up), no part of
 * the view, corners included on a 16:9 screen, lands on ground past the ridge, at any tilt from
 * this one up and any turn (the table came from a search over six seeds with 12 m to spare).
 * Close in (to 100 m) it may go anywhere at any tilt; from 120 m it looks at least 57° down and is
 * drawn in toward the middle as it rises; from 380 m it stays over the middle and tilts further.
 */
const BY_ZOOM: ReadonlyArray<readonly [number, number, number]> = [
  [105, -20, 0.25],
  [110, 0, 0.25],
  [115, 0, 1.0],
  [120, 80, 1.0],
  [140, 120, 1.0],
  [180, 120, 1.0],
  [200, 140, 1.0],
  [220, 160, 1.0],
  [240, 200, 1.0],
  [260, 220, 1.0],
  [280, 260, 1.0],
  [300, 280, 1.0],
  [320, 300, 1.0],
  [340, 320, 1.0],
  [360, 360, 1.0],
  [380, 380, 1.0],
  [400, 380, 1.08],
  [420, 380, 1.13],
  [440, 380, 1.18],
  [460, 380, 1.28],
  [480, 380, 1.33],
  [500, 380, 1.4],
];

function lookup(dist: number, k: 1 | 2): number {
  const t = BY_ZOOM;
  if (dist <= t[0]![0]) return t[0]![k];
  for (let i = 1; i < t.length; i++) {
    const r1 = t[i]!;
    const r0 = t[i - 1]!;
    if (dist <= r1[0]) return r0[k] + ((r1[k] - r0[k]) * (dist - r0[0])) / (r1[0] - r0[0]);
  }
  return t[t.length - 1]![k];
}

/** 7e: the lowest tilt the overhead camera may take at a zoom of `dist` m (0.06 at street level). */
export function minPitchFor(dist: number): number {
  return dist < 20 ? 0.06 : lookup(dist, 2);
}

/** 7e: how far inside the valley's edge (m) the look-at point must stay at a zoom of `dist` m (negative: it may go that far past the edge). */
export function panInsetFor(dist: number): number {
  return lookup(dist, 1);
}
