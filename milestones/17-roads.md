# 17: Roads

Row in `GAME_DESIGN.md`. Branch `m17-roads`. Opus 5.6, medium effort. Either Duet or the PC. Planned 2026-12-27 while building 16; no code yet.

## The owner asked for
- "Make it so the roads are like nodes, where you click on one spot then another and it builds in between"
- "have it so roads are auto built if something is nearby and needs the road the be build for it to be built"
- "Make it so roads have to be connected to the hall to count"
- "make it so you can't play stuff on top of roads" (only gates and walls may go over one)
- "Auto orient buildings doors to face the road"

## Decided already (owner, 2026-12-25; `DECISIONS.md`, "Planning after the beta")
- A building can't be placed by a road that doesn't reach the main building.
- A road cut later only warns, with a small mark: the buildings on it keep working.
- Only gates and walls go over a road. Today any building may be put on one and takes its tiles away.

## Where things are
Read with `tools/outline.ts`.
- **The rules:** `src/sim/roads.ts`: `roadMask` (cached per `roadRev`), `besideRoad` (a road along one side; a corner doesn't count), `roadPlan` (the tiles a line would lay), `buildRoad`, `clearRoads`. What needs no road: `ROADLESS` in `config.ts` (walls, gates, towers, lamp posts, outposts, wells).
- **Placing:** `src/sim/build.ts`: `buildProblem` (`noRoad` is asked last, and the bot counts on that), `PROBLEM_SAY`, `build`, `buildRoadAcross` (a road over a wall leaves a gate for 8 wood). `addBuilding` in `state.ts` calls `clearRoads`.
- **The line:** `lineTiles` in `src/sim/grid.ts` is a straight line, slanted too, that ignores what is in its way; `roadPlan` then drops the tiles that can't take road, so a road can have holes in it.
- **The mouse:** `src/game/buildTool.ts`: `LINE_TOOLS`, `dragStart` (press, drag, let go), `updateLine` (the road shown first), `rotate` (Z), `turns`. The trackpad's drag for lines goes the same way.
- **Doors:** a building's `turn` (0 to 3). `defaultTurn` in `state.ts` picks one from the id when nobody chose. The player's own is `BuildTool.turn`. The jetty and stair tower find their own (`jettyTurn`, `planAt`): leave them.
- **The bot mayor:** `src/sim/bot.ts`: `roadTo` lays two straight lines from the main building's south door. It builds from `buildProblem === 'noRoad'`.
- **Words that say "drag":** `hintWords.ts` (`house`), `helpWords.ts`, `tipWords.ts` (`road`, `cobble`), `PROBLEM_SAY.noRoad`.
- **Tests that hold today's rules:** `test/roadside.test.ts`, `test/cobbles.test.ts`, and the road over a wall in `test/walls.test.ts`.

## Open questions (ask at the start, multiple choice; the first answer is the recommended one)
1. **Which way does the road go between two clicks?** The shortest way round buildings, water and cliffs · one straight line, as today, stopping at the first thing in its way · two straight pieces with one corner.
2. **What does the second click do?** It lays that piece, and the next one starts there, until you right-click or press Esc · it lays the road and you start again.
3. **How far may the missing piece be that a building lays by itself?** Up to 6 tiles (12 m), shown before you click · up to 15 tiles · any distance.
4. **Can you still turn a building yourself?** Yes: its door faces the road at first, and Z turns it · no: the door always faces the road.

## Notes
- The missing piece is gravel (free), also beside a cobbled street.
- "Reaches the main building": road tiles joined side to side, from any tile touching the main building. Work it out once per `roadRev` and `gridRev`, not for every tile the mouse passes. A gate in a wall carries the road, open or shut.
- `lineTiles` steps slantwise, so today's slanted roads touch only at corners. Decide early whether a corner joins two tiles: if not, every slanted road in a saved town is cut. The simplest is to count corners as joined and to lay new roads side to side.
- Towns saved before this: buildings on a loose road keep working and show the warning. If the state's shape changes, raise `SIM_VERSION`.
- The shortest way must be the same on every machine (ties broken by tile number) and must not search the whole valley each frame while the mouse moves.
- No bot-town run here: it comes at the end of 18, for 15, 17 and 18 together. The bot is still taught the new rules, and a bot town must still grow.
- 16 put the "can't build here" note at the bottom of the messages' stack (`build-why` in `hud.ts`), so a longer reason has room.

## Out of scope
Placing what you can't afford and graying it (18), dust and sound when a road is laid or taken up (19).

## Done when
- Tests: joined and loose roads, a road cut later, each refusal, the piece laid by itself (and too far for it), doors turned to the road, a building refused on a road, a gate and a wall allowed.
- The bot mayor still builds a town (the tests that watch one pass).
- `npm test`, typecheck and build, once at the end.
- 📷 A road shown before the second click, a house with its missing piece shown, the warning on a cut road, a street with its doors facing it.
- 18's notes file written, with its questions.
- **Owner playtest:** lay out a street.

## Result
(filled in at the end)
