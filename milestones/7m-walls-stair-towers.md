# Milestone 7m: Better walls and stair towers (☁🖥 Duet or PC, 📷)

**Built 2026-12-22 (A and B), on branch `m7m-walls-stair-towers`. Merged into `main` the same day with the owner's OK; the owner's playtest is still to come.**

Notes written on the PC, 2026-12-21, from the owner's list. Goal and done-when: `GAME_DESIGN.md` row 7m. It needs nothing else first and goes before 7n (the catapult stands on its tower), 8 and 8a (ladders climb onto this layer).

Owner, 2026-12-21: "Rework how the walls look and especially the stairs". On the stairs: "Stairs inside towers. Make it have an interior because the general needs to go in. Also make it so other units can go on the wall". Later the same day: "The clipping in the slightly curved walls is an issue", and what he means by it: "the staggering as it goes around the corner".

## Where things stand
- **Stairs:** `wallStairs` (`src/render/city/buildings.ts`) is a solid block of 7 steps, 2.2 m up over 1.9 m, put against the inside face every 4th tile (`townView.ts`). It meets a parapet with no opening. The sim ignores the drawing: any inside tile next to a stone wall is a way up (`isFoot`, `wayUp` in `src/sim/walks.ts`).
- **The look** (`7c-shots/walls-stone.png`, `7j-shots/up-stairs.png`): a wide blank band under the parapet, stonework only on the lower half, big plain merlons on both sides, straight courses that step where the ground slopes, a flat green stripe for damp.
- **Curved walls stagger** (picture: `7m-shots/today-curve.png`, a half circle of 33 tiles drawn with the game's own code). Causes, measured there:
  - **Every 1 m span stands at its own ground height** (`footingSpan(...)[0]` per piece in `townView.ts`), so courses, coping and plinth step like stairs. On this nearly flat ground the steps reach 0.11 m, and 11 of 71 joints are over 3 cm.
  - **A curve is a few flat stretches with sharp turns:** `wallPieces` straightens the tiles within `BEND`, leaving 7 turns of 18° to 36° in the half circle. Up to 35° (`SMOOTH`) the turn has no pier, and past it a pier appears, so one curve mixes both.
  - **At a turn nothing is cut to fit:** `startOff` pushes both square-ended lines past the bend, up to 0.23 m each, and merlons crowd together there (`nearTop` only keeps them off piers and towers).
  - `tools/clip-check.ts` can't report any of this: `JOINED` skips overlaps between wall parts on purpose.
- **The stone tower** is 2.31 m square outside on one tile. That's too small for stairs a man can walk up in first person.
- **Only archers and the general go up** (7j's answer 1). In `army.ts`, `wallPosts` and the `goalUp` line both ask for `q.type === 'archer'`. Raiders can't reach or shoot anyone up top until 8.

## Rules (decided by the owner's answers)
1. **A stair tower:** a new 2×2-tile stone tower. It goes on a stone wall or stands alone. A door on the town side, a room inside, stone stairs round the walls, a doorway onto the wall walk on each joined side, and stairs on up to the roof.
   - Rough fit, to check with a render first: 4 m outside less 0.45 m walls leaves about 3.1 m inside. The wall walk at 2.2 m needs about 11 steps along one side; a roof near 6 m needs about 19 more along two sides.
2. **The general walks in.** He goes through the door, up the real steps and out onto the wall in first person, with no jump or fade. The camera, shield and sword must not cut into the walls.
3. **The wall's outside steps go.** `wallStairs` and the wall's own feet are removed, so a stone wall is manned only through a joined tower.
4. **Every foot squad can man the walls,** not just archers. Horsemen can't.
5. **A curved wall reads as one smooth wall.** Courses and coping run on without steps, following the ground as a slope; the curve is spread over many small turns; pieces are cut to meet at each turn; merlons keep an even spacing. Stone and palisade both.

## Build order (stop after A if the session gets long)
- **A. The look.** First fix the staggering and make a check see it. Then send three looks of the stone wall as pictures and wait for the owner's pick before redoing the rest.
- **B. The stair tower and who goes up.**

## Checks
- A new test lays curves of several sizes, on flat and sloping ground, in both materials. It measures the height step at each joint (under 1 cm), the turn at each joint and overlap between neighbours. It must fail on today's code before the fix.
- Tests: the way up only through towers; a wall with no tower can't be manned and the order says why; each foot squad climbs, fills posts and comes down; the general in, up, along and down; the tower destroyed with men inside; save bump.
- `squad-check` set piece J (archers on a wall walk) gets a stair tower; a new set piece mans a wall with archers and swordsmen together. `headless-raid` and `siege-check` as before or explained.
- The bot mayor and the test town still stand (the test town's ring gets a stair tower if its archers need one).
- Leave room for damage: 11 adds broken stages to these walls, so build them from pieces that can be swapped.
- 📷 the three looks; then the chosen wall straight, round a gentle curve (from above, and close up inside and outside, beside `today-curve.png`), diagonal, at a corner and on a slope; the stair tower outside, cut open, and from the general's eyes at the door, on the stairs, at the wall doorway and on the roof; a mixed squad on the wall.
- Owner playtest: draw a curved wall, put a stair tower on it, walk the general in and out onto the wall, and send swordsmen up.

## Answers (owner, 2026-12-21, at the start)
1. **Log walls: "Full redraw too"** (not the recommended light touch-up). They get new looks to pick from as well, beside the stone ones. Still no walk on top.
2. **The small stone tower stays, with its ladder** as a slower way up onto the wall. Only the stair tower has a room.
3. **Stair tower: 30 wood + 40 stone, from the manor.**
4. **Archers first, others fill the gaps** and strike down over the parapet.

5. **Towers get a redraw too** (owner, mid-build: "Towers should also have a redraw while you are at it"): the stone tower, the log watchtower and the fire lookout. Each look shown for the pick includes its matching towers.

## B: how the stair tower works (settled before building)
- **Shape:** `src/sim/stairTower.ts`, plain numbers in the tower's own metres. The way men move in it, the general's collisions, the drawn model (`src/render/city/stairTower.ts`) and the checks all read that file. 4 m outside, 0.45 m walls; the walk's floor at 2.2 m (11 steps along the left and top), the roof at 5.8 m (18 more, above the first flight and down the right side). Least headroom 1.85 m (eyes at 1.62). `test/stairTower.test.ts` walks all 1680 ways; `tools/stair-tower-preview.ts` draws it outside, cut open and from a man's eyes.
- **Openings:** 8 slots, two a side. The corner the stairs start in has none, so 6 can hold the door or a doorway. `Building.turn` (picked when it's placed) keeps that corner off the walls. Doorways and the door follow from what stands next to it, by one function that the sim and the drawing share.
- **Pieces:** a core and eight side panels (blank, door, doorway), so 11 can swap a panel for a broken one.
- **Sim:** building kind `stairtower`; a unit inside carries the tower's id and its height. Walls have no feet of their own; the small stone tower keeps its ladder, slower and farther to reach. It doesn't shoot by itself: the men on it do.
- **Losing the last tower:** men left on a wall with no way down climb down on the town side, slowly, and are hurt a little.

## Log
- Built on the PC in a worktree (`.claude/worktrees/m7m-walls-stair-towers`), while 7g runs in the main folder. Baseline tests pass at 0b5738d.
- **A, the stagger: fixed** in both materials (`wallRuns.ts`, `wallCut.ts`, `test/wallCurves.test.ts`): 0.0 cm gap and step at every joint (before: up to 135 cm and 20 cm), 1 to 13 degrees a joint from radius 5 tiles up. The cut shader, its shadows and slopes looked right in the real game. Every wall now turns its inside to the keep (`townOf`).
- **A, the looks: done.** The owner kept all six and asked for them to be tied to clans, then: "Make them not switchable while playing". `wallLooks.ts` holds the looks, `clanWalls.ts` the six pairs (working names, 9j's six houses): frontier (fieldstone + peeled logs, the default until 9j's picker), bastion (fortress stone + laid logs), merchant (limewash and brick + painted logs), royal (fortress stone + painted logs), highland (fieldstone + laid logs), river (limewash and brick + peeled logs). `wearClan` runs once in `main.ts` before the town is drawn. `?clan=merchant` in the address shows another; it's a reload, not a switch.
- The gatehouse and timber gate keep their shapes and take the clan's colours (`gateColours`). A brazier on a log tower now stands on the roof's peak, and its flag moved aside.
- The old wall and tower models are gone from `buildings.ts`. `clip-check.ts --clan=` and `wall-looks.ts --clan=` check one clan; `test/clanWalls.test.ts` keeps the looks clean. frontier, bastion and merchant together cover all six looks.
- Pictures: `7m-shots/clans.png` (each clan's stone and log walls in the real game), `pick-*.png` (the looks close, from before the joints were cleaned up). About 3.6 to 3.75 million triangles, 112 to 116 draws, 0.7 to 0.8 ms GPU on the PC in every clan; not measured on the slow target.
- **Next: B, the stair tower and who goes up.** It must be drawn in each of the three stone looks (add it to `wallLooks.ts`). Men up top stand at tile centres up to about 1.7 m from the drawn walk: use `drawnWalls`/`wallSpots`.

- **B, the shape: done.** The stairs fit, by the numbers and in the cutaway, in all three looks. About 7,000 triangles a tower before hidden faces of joined walls.
- **B, the sim: done** (save version 17; saves from 12 to 16 are carried over, older ones are refused cleanly). `src/sim/stairs.ts` (where each tower's door and doorways are, how men move inside), `walks.ts` (ways up only through a stair tower or, slower, the small stone tower's ladder: 4 s, one man at a time), `army.ts` (every foot squad; archers take posts first). An order onto a wall with no way up says why: the tower isn't finished, its door is built shut, or "There is no way up onto that wall: build a stair tower on it." A gate breaks the walk, so each stretch needs its own tower. The door moves by itself when something is built in front of it.
- **Losing a tower:** men inside take 15 damage and land on the ground; men left on a wall with no way down let themselves down on the town side in 3 s for 5 damage.
- **Picked by the builder, change if wrong:** the tower has 1400 hp, a roof for 6 archers, and shoots nothing by itself.
- **B, the drawing: done.** `wallWalk.ts` puts men on the walk as drawn (the walk's own line, not tile centres) and keeps people on the ground out of the drawn stone on curves. Inside, the tower is limewashed and has two lanterns. In first person the near plane is closer, so his eyes never cut into stone (`test/wallWalk.test.ts` walks every way through).
- **Fixed on the way:** F sometimes did nothing on a fast screen (since M4: first person ended before the general's first tick). The fortress look's stone band crossed the wall doorway at chest height; it now runs above it. Braziers and torches on stone walls stand on the parapet, clear of the walk.

## Checks at the end (2026-12-22)
- Whole test suite and typecheck clean. `collision-check` seeds 1 to 3 PASS.
- `squad-check` A to K PASS. J (archers on a stone wall, now through a stair tower): all up, as many killed as from behind the palisade, nobody lost. **K, new** (archers and swordsmen on one wall, swordsmen sent first): all archers up, 75% of the swordsmen in the gaps, 30 strokes over the parapet, nobody lost, all 24 raiders killed. The swordsmen don't clearly save the wall: 110 damage against 117 with the archers alone over 6 seeds, 108 against 120 over 12, and slightly worse on 1 or 2, so run it with 6 or more (E too, which has always failed on 1). Same seed, same hash.
- `headless-raid`: the same as before part B (wall damage 257.6, walls lost 1.0, keep hp 810.8). `siege-check`: all as expected. In J the palisade side's damage went from 69 to 9, because men posted on the ground stand in different spots.
- `year-runner`: 20 of 20 towns, nobody hungry, all raised to a keep.
- `clip-check` on every model and with `--town` for frontier, bastion and merchant: PASS.
- The general in the real game, walked frame by frame through a tower on a curve, a straight and a diagonal: never stuck, never more than 2.9 cm up or down in a frame.
- The placing previews of the stone wall and the stair tower draw right in the real game.
- **Frame time** (production build, 4x CPU slowdown, 1280x800, pixel ratio 2, on the PC): overhead 154 fps without stair towers, 153 with six. In a raid (40 sent, 20 to 26 left while measuring, 14 of 20 men up top): overhead 99, the general on the roof 64, in the room 65; 95% of frames under 14 ms. The first try was slower: keeping a crowd out of a drawn wall cost 6 ms a frame, and now costs 0.2.
- **Known, the same before 7m: the game stutters twice a second while raiders are hitting a wall.** 20 frames of about 120 ms in 10 s at 4x slowdown, on this build and on 41cb235 alike; none without a raid. Each one is the raiders' path field being rebuilt as a wall's health drops (`refreshPathCosts` every 0.5 s, 26 ms on the PC).
- **Not looked at:** the axe and the bow close to a wall inside the tower (sword and shield are fine). Nobody but the builder has played it.

## Pictures (`7m-shots/`, the bastion clan, real game except the cutaway)
`b-wall-straight`, `b-wall-curve-above`, `-outside`, `-inside`, `b-wall-diagonal`, `b-wall-corner`, `b-wall-slope`, `b-tower-outside`, `b-tower-cut.png` (software render), `b-eyes-1-door` to `b-eyes-5-roof`, `b-squad`.

## For 7n (engines on towers)
The roof is at 5.8 m and about 3.1 m across inside the parapet. The stairs come up through an opening on one side with a rail round it (`HATCH`, `TOP`, `ROOF_POSTS` in `src/sim/stairTower.ts`); an engine must leave that and the top step clear.
