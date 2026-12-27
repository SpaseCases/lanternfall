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

## Answers (owner, 2026-12-27: the recommended one for all five)
1. **A waiting site:** a small puff when it is placed, the full drop and thud when it is paid for.
2. **Two kinds of collapse:** taken down, it sinks straight down in a cloud of dust; destroyed, it breaks up and topples, louder.
3. **About 2 seconds,** the dust hangs 2 more.
4. **A felled tree** tips over on the last blow, lies about 5 seconds, sinks away and leaves the stump. (The notes first said "while the woodcutter works on it". In the sim he takes his logs and leaves the moment it is cut, so the question was asked with what can be built.)
5. **Trees cleared for a building or road** fall too, all at once, away from it, and leave no stump.

## What is built where
- `src/render/falling.ts` (no three.js): `Falling.look` compares the state with the last look and keeps every drop, collapse, tree, road stone and puff, their ages, and the sounds as they land; `layDown` finds where a tree has room.
- `src/render/fallingView.ts`: draws them; `toppling` is the one shader for both collapses.
- `src/render/townView.ts`: `piecesOf` (what a building was drawn with), `lifts` (a dropping building's height). `city/forest.ts`: `treeLook`. `hidden.ts`: `userData.ends`, where each part's triangles end.
- `src/audio/ears.ts`: takes the cues from `Falling`, no longer finds placed and lost buildings itself.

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

## Result (2026-12-27)
Built as answered. The sim is untouched, so saves are too. Pictures: `19-shots/falling.jpg`.
- **Put down:** drops from 1.7 m in about a quarter of a second, a thud, a ring of dust. Every kind.
- **Taken down:** shudders and sinks in about 2 seconds. **Destroyed or burnt:** breaks into its own parts, which fall outward and sink away. The main building too, when the town is lost; it leaves some rubble.
- **Roads:** gravel or cobbles drop in, or hop out, with dust.
- **Trees:** lie 5 seconds if cut, 1 second if cleared for something. A tree with no room for all of it shrinks as it falls; with none at all it sinks upright. Trees that burnt in a wildfire don't fall.
- **Sounds:** new thuds and a longer knock-down, and new ones for gravel laid and taken up, a trunk cracking, a tree landing. Destroyed keeps 12's recording.
- Clicks made while the game is paused still play their effect.
- A gate put in a wall, or a lamp post making room for a house, doesn't count as knocked down.

**Checked:** `npm test`, typecheck, build. `test/falling.test.ts`: all kinds with drop and both collapses, more than 400 felled trees on 3 seeds with none across a building or road, the same state hash drawn and undrawn. `sound-check` for the new sounds: at their levels, nothing shrill. One picture sheet, retaken once after making the dust stronger.

**Frame time** (`tools/falling-bench.js`, 4x slowdown, 1280x800x2, Medium, no raid, worst frame in ms, two runs each):

| | main | 19 |
|---|---|---|
| ten broken at once | 20, 26 | 20, 26 |
| ten trees at once | 20, 20 | 20, 20 |
| one taken down | 46, 45 | 45, 52 |
| ten taken down in one frame | 59, 72 | 65, 66 |

**Not met:** the 50 ms goal for ten taken down in the same frame. It was so before 19: the sim works out deer's and villagers' ways again (a profile: about 34 of 65 ms), and the ground's banks are rebuilt. Handed to 13b. With a raid on, raiders' path-finding adds more (up to 98 ms with ten at once).

**Not checked:** how any of it sounds (nobody has listened yet), a collapse seen in first person and its small shake, winter's white dust, a real MacBook Neo.

**Owner playtest:** listen to a house placed, a road laid and a building taken down; take down a street; watch a woodcutter. Report: too loud or too quiet, too much dust, a tree that falls oddly.
