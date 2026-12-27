# 18: Placing and waiting

Row in `GAME_DESIGN.md`. Branch `m18-placing-waiting`. Opus 5.6, medium effort. Either Duet or the PC. Planned 2026-12-27 while building 17; no code yet.

## The owner asked for
- "Be able to build stuff you can't afford but you have to wait on the resources"
- "gray out buildings you can't afford"
- "when you have a building that has nodes, when you select it, all of those nodes in your screen show up so you know where to place it"

## Decided already (owner, 2026-12-25; `DECISIONS.md`, "Planning after the beta")
- Waiting sites are paid **oldest first, each in full** once the stores have enough. Not bit by bit.
- Gray in the build bar means "will have to wait". It can still be picked.
- **One small bot-town run at the end** (Normal, 8 seeds; the owner OK'd it), for 15, 17 and 18 together. If most towns no longer reach the keep by year 4, lower the people numbers.

## Where things are
Read with `tools/outline.ts`.
- **Placing and paying:** `src/sim/build.ts`: `buildProblem` (says `wood` or `stone` just before the road check, so today a short store hides a missing road), `build` (takes the cost at once), `buildWall` and `wallPlan` (a line stops where the wood runs out), `buildRoadAcross` (cobbles stop where the stone runs out), `demolish` (a site not finished gives all its cost back: a waiting one must give nothing).
- **The site:** `Building.work` counts down as builders work (`grep -n "work > 0" src/sim/*.ts`: 18 files ask whether a building is finished). A waiting site needs its own mark in the state, so `SIM_VERSION` goes up (older saves may break before 1.0).
- **Other things that spend:** `repairs.ts`, `upgrades.ts`, `grand.ts`, squads and engines. They pay at once today.
- **The bot mayor:** `src/sim/bot.ts` builds when `buildProblem` says nothing or only a road (`lacksRoad`). It must not fill the line with sites it can't pay.
- **The road a building lays itself (17):** `missingPiece` in `src/sim/roadWay.ts`, laid by `build`.
- **The build bar:** `src/ui/hud.ts`; costs in words: `toolNeeds` in `src/ui/tipWords.ts`. The message beside the bar is `BuildTool.problem`.
- **Resource spots:** `digTiles` in `src/sim/nodes.ts` (stone, ore), `bushesNear`, `herdsNear`, `jettyTurn` (water), `plantInReach`. The rings of reach are `placing` in `src/game/buildTool.ts`. 17's `src/render/cutMarks.ts` draws flat marks that face the camera in one draw: copy its way for the spots.

## Open questions (ask at the start, multiple choice; the first answer is the recommended one)
1. **What may the line of waiting sites hold back?** Only other new sites: repairs, soldiers and upgrades still spend as they like · everything that costs wood or stone, until the oldest site is paid · nothing: a cheaper site further back may be paid first.
2. **How does a waiting site look?** The building's see-through shape in gray, with its place in the line over it · a bare staked-out plot · the finished shape in blue.
3. **How many sites may wait at once?** As many as you like · 5 · 10.
4. **May walls wait too?** Yes, a whole dragged wall waits as one place in the line, and is paid piece by piece · no: a wall still stops where the wood runs out.
5. **Which spots light up when you pick a building that needs one?** Every one on your own land in view, and those on land you don't own yet fainter · only those on your own land · every one in view, all the same.

## Notes
- The answer to 1 changes the sim most: settle it before any code.
- A waiting site keeps its ground: nothing else can go there, and people walk round it or through it (pick one and test it).
- A waiting site taken down gives nothing back. A raid can't hurt what isn't there yet.
- `buildProblem` splits in two: what makes a spot impossible, and what only has to wait. A missing road is the first kind.
- The spots are worked out once when a tool is picked or the town changes, not each frame.
- The bot-town run is `tools/year-runner.ts` with 8 seeds, one seed at a time side by side; its line is in `TOOLS.md`.

## Out of scope
Dust, sounds and animations for placing (19).

## Done when
- Tests: the line's order, each site paid in full, a site taken down while waiting, a save with waiting sites, the bot still builds a town.
- The bot-town run: most towns still reach the keep by year 4, or the people numbers are lowered.
- `npm test`, typecheck and build, once at the end.
- 📷 Three sites waiting in line, the build bar with grayed buildings, the spots lit up for a quarry.
- 19's notes file written, with its questions.
- **Owner playtest:** queue three buildings with empty stores.

## Result
(filled in at the end)
