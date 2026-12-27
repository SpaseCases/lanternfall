# 19: Placing and destroying, seen and heard

Row in `GAME_DESIGN.md`. Branch `m19-placing-destroying`. Opus 5.6, medium effort. **PC only** (sound). Planned 2026-12-27 while building 18; no code yet.

## The owner asked for
- A drop with dust and a thud when you click to place, roads too.
- A collapse with dust and sound for every building and for roads, whether you take it down or raiders destroy it.
- "Make sure there are animations for falling trees"

## Decided already
- Trees tip over and fall when they are cut, whoever cuts them (2026-12-27).
- Drawing only: the sim doesn't change, and the state hash is the same drawn and undrawn.
- The general's own hatchet is 20; its falling tree is this one.

## Where things are
Read with `tools/outline.ts`.
- **What is heard today:** `src/audio/ears.ts` (`Ears.compare`): a new building in `s.buildings` plays `place` or `placeStone`, one taken down `knockDown`, one lost to raiders `collapse`. Roads and felled trees are silent, and so is a site that joins the line (18): its sound comes when it is paid for.
- **The sounds:** `src/audio/shots.ts` (drawn in code), `bank.ts` (`SHOT`, `RECORDED`: loudness and takes), `tools/sound-check.ts` to listen.
- **Buildings:** `src/render/townView.ts` (`layout`: rebuilt when `gridRev` moves, so one that is gone vanishes at once; `layoutRuins`: the rubble of walls, gates and towers); a building going up: `city/rising.ts` (`siteStage`).
- **Waiting sites (18):** `src/render/waitingSites.ts` and `siteModels.ts`; `s.waiting` in the state. A paid site keeps its id, so the drawing can tell "paid now" from "placed now".
- **Roads:** drawn into the ground (`src/render/city/ground.ts`, `pathView.ts`) when the sim's `roadRev` moves.
- **Trees:** `src/render/city/forest.ts` (`patchTrees`: a felled tree becomes a stump in one step, up to 12 a call, else the whole wood is laid out again); `fell`, `treePos` in `src/sim/nodes.ts`. Felled for a building: `clearTrees` (gone, no stump).
- **Dust there is already:** the puffs of a catapult's stone (`src/render/engineView.ts`, `DUST`) and of the siege (`siegeView.ts`, `dust`). Use one shared set of puffs for this milestone.
- **Something that falls and then sinks away:** `src/render/fallen.ts` (the dead: `makeRoom` finds a side with room, `REST_SECONDS`, `SINK_SECONDS`). A tree can pick its side the same way.

## Open questions (ask at the start, multiple choice; the first answer is the recommended one)
1. **A site that has to wait: when does it drop?** A small puff when you place it, the full drop and thud when it is paid for · the full drop when you place it, nothing when it is paid · only when it is paid.
2. **Should taking a building down look different from raiders destroying it?** Yes: taken down, it sinks straight down in a cloud of dust; destroyed, it breaks up and topples, louder · no, the same collapse for both.
3. **How long does a collapse take?** About 2 seconds, the dust hangs 2 more · under 1 second · 4 seconds or more.
4. **What becomes of a felled tree?** It lies there while the woodcutter works on it, then turns into the logs he carries, about 5 seconds · it fades out as soon as it is down · it lies there until the end of the day.
5. **Trees cleared to make room for a building: do they fall too?** Yes, all of them at once, away from the building · no, they vanish as now.

## Notes
- What starts an effect is a difference between two looks at the state (as `ears.ts` does), never a new event in the sim. The first look at an opened town starts nothing.
- A fast game (3×) and a paused one: effects run on game time, like the walkers, and stop with it.
- A tree falls away from the man who cut it, but to a side with no building, wall or road in reach. With no free side it goes the freest way and shrinks as it goes.
- Ten at once (a wall breaking, a row of houses taken down) share one draw per kind of piece; a cap on puffs, the oldest go first.
- No Light effects or Low Detail (22): fewer puffs, but the fall itself still plays.
- In first person a collapse beside the general can shake the view a little (`shake` in `src/game/firstPerson.ts`). No setting turns shake off yet, so keep it small.
- Fire already has its own end for a burnt building (7r); give it the collapse, not a second fire.

## Out of scope
The hatchet and carrying logs (20). New rubble models: a building that leaves nothing today still leaves nothing.

## Done when
- Same state hash drawn and undrawn; every building kind and roads have both the drop and the collapse (a test goes through all kinds).
- A felled tree never falls through a building (a test over many felled trees).
- No frame over 50 ms when ten buildings or trees fall at once, on the stand-in.
- `npm test`, typecheck and build, once at the end; `tools/sound-check.ts` for new sounds.
- One picture sheet: a drop, a collapse and a falling tree, a few steps each.
- 20's notes file written, with its questions.
- **Owner playtest:** listen, take down a street, watch a woodcutter.

## Result
(filled in at the end)
