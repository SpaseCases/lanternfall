# Milestone 9i: Work and building animations (🖥 PC only, branch `m9i-building-stages`)

Goal and done-when: `GAME_DESIGN.md` row 9i. Opus 5.6 medium. Most of it was done in the art redo (`milestones/villager-look.md`). Left: buildings that rise in stages, and motions for jobs added since.

## What's already there (after 9h)
- Sites: `SITE_MODEL` in `src/render/townView.ts` (one scaffold a size until it's finished); `upScaffold` in `src/render/city/bettered.ts` for upgrades. `Building.work` is what's left to build, `Building.up` what's left of an upgrade.
- Snow lies on any town model by itself (`src/render/city/roofSnow.ts`), so new stage models need nothing for it.

## Checks
- `villager-check` for each new motion, `clip-check` on the stage models only, one look at the end. No `year-runner`.

## Open questions (each has a recommended answer; silence keeps it)
1. **How should a building rise?** Recommended: three stages inside the scaffold: footings, a bare timber frame, then walls with an open roof. Or: the finished building growing upward course by course.
2. **Which jobs get a motion of their own?** Recommended: only those that still share one and are seen outdoors from above; indoor jobs keep what they have.
3. **Upgrades too?** Recommended: no, they keep the scaffold round the old building.
