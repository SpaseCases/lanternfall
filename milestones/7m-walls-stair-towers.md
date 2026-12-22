# Milestone 7m: Better walls and stair towers (☁🖥 Duet or PC, 📷)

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
