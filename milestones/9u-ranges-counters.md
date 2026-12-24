# Milestone 9u: ranges and stock counters

Row: `GAME_DESIGN.md`, 9u. Branch `m9u-ranges-counters`. Opus 5.6, medium effort. Starts after 9s is merged.

## Questions for the owner (recommended answer first)
1. **How should a range look on the ground?** A soft filled circle with a clear edge, one colour per kind of building / only an edge line / the tiles it reaches tinted.
2. **When do ranges show?** While placing and when the building is picked / also a key that shows every range at once.
3. **How do the counters look?** A small number with a picture over the spot, on 9s's paper / a bar that empties / only when the mouse is near.
4. **When do the counters show?** Always when zoomed in, hidden from far away / only with a hut picked or being placed / always.

## What it must do
- Every building that affects an area draws the same reach the rules use, read from `config.ts`, never a second number.
- Every food source out on the land (berry bushes, herds, fishing spots) shows how much is left, over the spot.
- A test that the drawn reach equals the rules' reach for each building, and that the counts match the sim. 📷 a range and each counter.

## Where things are
Not looked up yet: start with `grep -n "reach\|range" CODE_MAP.md` and `src/game/buildTool.ts`. The paper look is `src/ui/paper.ts` (9s).
