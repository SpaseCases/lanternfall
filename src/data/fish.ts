// 7g: the river's fish (built and moved in tools/bake/fish.ts and fishMoves.ts). Each is a body of its own,
// public/units/fish-<kind>.bin. Its movements sit in the animals' slots:
//   idle = holding in the current, walk = swimming, gallop = darting, rear = a leap out of the water, fall = flopping when caught.
// In the water its middle is at the origin; the flop lies on the ground, y = 0, and starts and ends lying still.
export const FISH_KINDS = ['trout', 'salmon', 'pike', 'perch'] as const;
export type FishKind = (typeof FISH_KINDS)[number];
export const fishBody = (k: FishKind): string => `fish-${k}`;
export const FISH_BODIES: readonly string[] = FISH_KINDS.map(fishBody);
