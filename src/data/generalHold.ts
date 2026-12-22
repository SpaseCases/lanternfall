// How the general's shield is strapped on in first person (7b C), in the shield's own space (its
// face toward -Z, the board's back at z = `back`, y up): the fist closes round the bar at `bar`, the
// bar runs square to the strap line, and the forearm lies along the board from the fist toward the
// elbow (`strap`). Read by the view (src/render/general/viewModel.ts) and by the baker that builds
// the shield's bar, pad and strap on these numbers (tools/bake-general-gear.ts).
export const SHIELD_GRIP: { bar: [number, number, number]; strap: [number, number, number]; back: number; half: number; r: number } = {
  bar: [0.07, 0, 0.1129],
  strap: [-0.8, -0.6, 0],
  back: 0.006,
  /** The bar's half length and radius (25 mm across: a fist closes round it, not a pencil). */
  half: 0.06,
  r: 0.0125,
};
