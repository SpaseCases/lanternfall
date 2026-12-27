# 17: Roads

Row in `GAME_DESIGN.md`. Branch `m17-roads`. Opus 5.6, medium effort. Either Duet or the PC. Built by Duet 2026-12-27 on `m17-roads-j32std` (the only branch its session could push to).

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
- **The way and what counts:** `src/sim/roadWay.ts` (new): `roadWay` (shortest way), `joined`, `besideJoined`, `reachesTown`, `cutOff`, `missingPiece`, `doorTurn`.
- **The road itself:** `src/sim/roads.ts`: `roadMask`, `layRoad`, `besideRoad` (any road, joined or not).
- **Placing:** `src/sim/build.ts`: `buildProblem` (`noRoad`, `looseRoad`, `onRoad`), `lacksRoad`, `build` (lays the missing piece, turns the door), `roadTrip`, `buildRoadAcross`, `closeRoad`. Rubble: `ruinBlocked` in `repairs.ts`.
- **The mouse:** `src/game/buildTool.ts`: `roadClick`, `updateRoad`, `wayTo`, `endRoad`, `facesRoad`, `rotate`. Esc is in `src/main.ts`.
- **The mark:** `src/render/cutMarks.ts` (new); the words are `CUT_SAYS` in `src/ui/buildingPanel.ts`.
- **The bot mayor:** `src/sim/bot.ts`: `place`, `buildAt`, `roadTo`, `nextRoad`.
- **Tests:** `test/roadside.test.ts` (the rules), `test/road-clicks.test.ts` (the mouse), `cobbles`, `walls`.

## The owner's answers (2026-12-27: "A for all four")
1. The road takes the **shortest way round** buildings, water and cliffs.
2. The second click lays that piece and **the next one starts there**, until a right-click or Esc.
3. A building lays its missing piece by itself **up to 6 tiles**, shown before you click.
4. **You can still turn it:** the door faces the road at first, and Z turns it.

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
**What you asked for**
- **Click, click:** with a road picked, the first click sets where it starts and the road to the mouse shows in green. Each click lays it, and the next piece starts there. A right-click or Esc ends the road; Esc again puts the tool down. Two clicks on one spot lay one tile. Press, drag and let go still lays one piece.
- **Through a wall** it goes only where round is more than 6 tiles longer: a gate for 8 wood, as before. It uses a gate that is already there.
- **A road counts only if it reaches the main building.** By a loose one, a building is refused and the note says why. The road tool says "Not joined to your main building yet" before you click.
- **The missing piece lays itself:** a building within 6 tiles of a road that counts (or of the main building) shows the gravel it will lay, and lays it, free.
- **Nothing goes on a road** but walls and gates.
- **Doors face the road.** Z turns the one in hand; the next faces its own road again.
- **A road cut later:** a small round mark with a broken road stands over each building it cut off, and its panel says so. The building keeps working.

**Older towns**
- They open as before: nothing new is saved, so `SIM_VERSION` didn't change.
- Slanted roads still count, since a corner joins two tiles.
- Buildings on a road that never reached the main building get the mark and keep working. Join the road up and the mark goes. No building is turned round.

**The rules' small print:** rubble on a cut road can still be rebuilt. A gate carries the road even when fallen, and taking a gate off a road puts the road back.

**Checks:** typecheck and build pass. `npm test`: everything passes but one, which is `main`'s own, as in 15 and 16: `test/viewModel.test.ts` says `src/data/generalGear.ts` is out of date with its builder (that computer runs Node 22, not 24). The bot mayor still builds a town.

**Also fixed here (older than 17):** a saved town opened from the title was drawn on a plain land, without its own woods, ponds and streams, since Milestone 10. Only `createState` set the land, and an opened town skips it. `src/main.ts` now sets it before the world is built (test in `saves.test.ts`). The saves themselves were always right.

**Not checked**
- **No real browser:** Duet's has no 3D. The clicks were tested by driving the real build tool with a made-up mouse, not by hand, so the feel of it, the right-click on a trackpad and the tooltip texts want a try.
- **Frame time** wasn't measured (this row doesn't ask). Working out a road took 1 to 3 ms on Duet's computer, the longest ones (100 tiles or more) about 25 ms, once each time the mouse reaches another tile. If it drags on a MacBook Neo, look at `wayTo` first.
- **How bot towns grow over years** with these rules: the run at the end of 18.

📷 `17-shots/`: `road-before-click`, `house-missing-piece`, `cut-road-mark`, `street-doors`. The game's own drawing code on a computer without a graphics card (High detail, no villagers and no panels), so they are close to the game but not taken from it. Retaken the same day: the first ones were drawn on the wrong ground (the picture script set the town's land after building the world), which buried some gardens' soil.
