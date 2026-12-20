// How far the overhead camera may zoom out, how low it may tilt and how far it may pan at each
// zoom. Pure (no DOM), so tools/rim-check.ts can check them against the land over seeds.

/** 6d (owner's pick): out far enough to see the whole 768 m valley (150 before). 7e: 850 → 720 once the land past the mountains was cut back (owner: "Pull"); from 720 m at the steepest tilt it allows the valley still fits the screen. */
export const MAX_DIST = 720;

/** 7e: zoom (m) → lowest tilt (rad), checked over seeds by `tools/rim-check.ts --camera`. */
const TILT_BY_ZOOM: ReadonlyArray<readonly [number, number]> = [
  [150, 0.25],
  [220, 0.66],
  [300, 0.8],
  [350, 0.9],
  [400, 0.99],
  [500, 1.02],
  [600, 1.1],
  [720, 1.15],
];

/**
 * 7e: the lowest tilt the overhead camera may take at a zoom of `dist` m. Close in it is free
 * (0.25, or 0.06 at street level). Zoomed out high above the ring of mountains it tilts up, so the
 * view's top edge and corners land on the land that is drawn (TERRAIN_REACH past the edge), not
 * on the empty haze behind it. Below about 120 m up the ring hides that anyway (the rim check),
 * and the blend from 150 to 220 m keeps the camera under that height.
 */
export function minPitchFor(dist: number): number {
  if (dist < 20) return 0.06;
  const t = TILT_BY_ZOOM;
  if (dist <= t[0]![0]) return t[0]![1];
  for (let i = 1; i < t.length; i++) {
    const [d1, p1] = t[i]!;
    const [d0, p0] = t[i - 1]!;
    if (dist <= d1) return p0 + ((p1 - p0) * (dist - d0)) / (d1 - d0);
  }
  return t[t.length - 1]![1];
}

/**
 * 7e: how far inside the valley's edge (m) the look-at point must stay at a zoom of `dist` m
 * (negative: it may go that far past the edge). Zoomed all the way out the view is near the
 * valley's middle, showing all of it, and its corners never reach past the drawn land.
 */
export function panInsetFor(dist: number): number {
  return -20 + 300 * Math.max(0, Math.min(1, (dist - 300) / 420));
}
