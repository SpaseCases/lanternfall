// Where a villager's hands go on the things they haul (metres in the villager's own space: +Y up,
// +Z ahead, the figure's left at +X). The baked arms reach for these places
// (tools/people/rig.ts), and the crate and the cart are drawn at them (src/render/unitView.ts,
// carts.ts), so a change here needs `node tools/bake-villagers.ts` too.

/** The crate a villager carries in front of them: its middle and its size. */
export const CRATE = { at: [0, 1.04, 0.335], size: [0.42, 0.26, 0.32] } as const;
/** The cart's shafts: half the width between them, and where the hands close on them. */
export const SHAFT = { x: 0.36, y: 0.86, z: 0.04, slope: 0.3 } as const;
