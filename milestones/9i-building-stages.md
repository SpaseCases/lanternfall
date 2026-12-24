# Milestone 9i: Work and building animations (🖥 PC only, branch `m9i-building-stages`)

Goal and done-when: `GAME_DESIGN.md` row 9i. Opus 5.6 medium. Most of it was done in the art redo (`milestones/villager-look.md`). Left: buildings that rise in stages, and motions for jobs added since.

## What's already there (after 9h)
- Sites: `SITE_MODEL` in `src/render/townView.ts` (one scaffold a size until it's finished); `upScaffold` in `src/render/city/bettered.ts` for upgrades. `Building.work` is what's left to build, `Building.up` what's left of an upgrade.
- Snow lies on any town model by itself (`src/render/city/roofSnow.ts`), so new stage models need nothing for it.

## Checks
- `villager-check` for each new motion, `clip-check` on the stage models only, one look at the end. No `year-runner`.

## Decisions (owner, 2026-12-23, asked at the start)
1. **Rising:** "Three stages": footings, a bare timber frame, then walls with an open roof, inside the scaffold, shared by building size.
2. **Jobs:** "New motions. Some can go inside if it makes sense." Found: whoever had no motion of their own (baker, miller, brewer, innkeeper, priest, coppersmith, minter) fell back to the miner's pick at the building's wall. Built as: the priest and the minter go indoors; the others work outside by the front. Also new, because they shared a motion that made no sense: the weaver (was hammering a glowing bar at the loom), the animal keepers and the berry pickers (were planting a sapling).
3. **Upgrades:** no stages, they keep the scaffold round the old building.

## Where things are
- `src/render/city/rising.ts`: the site models, `site(n, stage)`; `src/render/townView.ts`: `siteStage`, `layout` (which one), the `rev` key in `update` (when to lay out again).
- `src/data/villagerClips.ts` (names, in file order), `tools/people/kit.ts` (tools held), `tools/people/acts.ts` (`ACTS`: the motions' keys), then `tools/bake-villagers.ts`.
- `src/render/villagerLife.ts`: `spotFor` (who does what, where), `live` (mode 'work'), `rejoin` (out again).
