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

## Result (2026-12-23, on the PC)
Built, on branch `m9i-building-stages`:
- **Sites rise in three stages:** footings (first quarter of the work), a timber frame, then walls under a half-laid roof (from 62%). Fifteen models, one for each size and stage, 136 to 2,392 triangles. A church or tavern being made grand goes through them again, as it was already drawn as a site.
- **Eight new motions with their tools:** the baker kneads at a trough, the brewer stirs a tub, the coppersmith beats a pan on a stump, the innkeeper sweeps, the miller tips sacks into a bin, the weaver works the loom, coop, pig and pasture keepers scatter feed, the gatherer picks into a basket. The priest and the minter go in at their door and stay out of sight.
- **The weaver** used to stand outside the bay hammering the air, and walked through a dye vat. She now goes in between the cloth and the vats and stands on the bay's floor.

**Checks:** all tests, typecheck and build pass. `clip-check` clean on the 15 site models. `villager-check` passes for the 8 new motions on all 12 bodies. `collision-check`, seeds 1 and 2: nothing walked through, nobody stuck. One browser look (dev build) at sites in all stages and the bakery, windmill, brewery, coppersmith and weaver at work; no console errors.

**Failed on the way, fixed:** the sweeper's right forearm went up to 46 mm into the chest on three bodies.

**Cost:** a villager's files grew by about a tenth and the three frames files by about a quarter (roughly 9 to 11 MB together). Near bodies have a few hundred more triangles, for tools folded away when not in use; far bodies stay at 900.

**Not checked:** the innkeeper, the keepers, the gatherer and the priest in the browser (motions and rules only); frame time (this milestone's rules ask for none); balance (9k).

**Assumed:** quarry and mine share the pick, smith and forge share the hammer. Buildings of one size share their stages, so an open market square goes up as a timber hall.

**Owner playtest:** can you tell each villager's job from above? Do the stages read as a building going up?

Pictures: `milestones/9i-shots/`.
