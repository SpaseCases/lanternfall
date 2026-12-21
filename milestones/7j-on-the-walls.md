# 7j · On the walls (notes written by 7c, 2026-12-20)

## The ask
Owner, 2026-12-20: "make it so you can place towers on the walls that people can stand on, you clip them on to corners or any segment you want." And: "There should also be wooden archers towers that look more like fire lookouts that you can place anywhere, but there should be ones that click into the walls."

## What 7c already did (look and placing only)
- A tower can be placed on any wall tile (a corner, a straight run or a 45° run). It takes that segment's place, like a gate does, for the tower's cost (20 wood, 10 stone); the walls on both sides run into it.
- Three looks, chosen by what stands beside the tower (`towerLook` in `src/render/wallRuns.ts`): alone, a **wooden fire lookout** (splayed log legs, X braces, ladders, a catwalk and an open cab under a hipped roof); among palisades, a **log watchtower** (plank blockhouse, braced posts, a breastwork platform, a ladder); with stone beside it, the **square stone tower** (round 4: corbelled, crenellated top where archers stand, cross arrow loops).
- The sim didn't change: a tower is still one solid tile that shoots by itself (`combat.ts`), whatever it looks like.

## Why standing on them waits for 7j
Units in the sim are flat: every soldier, raider and the general stands on the ground, and walls and towers are solid tiles they walk round or hit. Standing on a tower or a wall walk needs a height layer:
- a unit up top is out of reach of raiders' swords below, and doesn't block the ground under it;
- the only ways up are stairs and ladders (a tower's ladder, steps behind a stone wall), so getting up and down is part of the pathing;
- archers up top shoot further and over the wall; raiders' archers can shoot back;
- the general climbs up in first person and can fall or jump off.
That touches pathing, combat, the general and the save, so it is a milestone of its own, not a look change. M8's ladders and siege towers climb onto the same layer, so 7j goes **just before M8**.

## Questions (answered: owner, 2026-12-20, "Go with all five")
1. **Who can go up?** Archer squads and the general only (recommended: spearmen and swordsmen hold the ground behind the gate); or every squad.
2. **What does height give?** Archers on a tower or wall walk shoot a third further and can't be reached by raiders' swords (recommended); or the same range, only safety.
3. **Wall walks too?** Stone walls get a walk on top that men can stand on, reached by steps from inside; palisades only at their towers (recommended, since a log wall has no room to stand); or towers only.
4. **Empty towers?** A tower with nobody on it still shoots by itself as now, and men up top add their own arrows (recommended); or towers only shoot when manned.
5. **Wooden towers cost wood only?** The lookout and the log watchtower 30 wood and no stone, the stone tower as now (recommended, so a wooden town needs no quarry for towers); or one cost for all three.

## Checks to plan
- Tests: up and down only by ladders and steps; a unit up top isn't hit by melee from below; range bonus; a tower clipped onto a wall keeps the wall walk joined on both sides; save version bump.
- `squad-check` gains "E man the walls" with archers on a wall walk, and a new "archers in towers" set piece over 6+ seeds; `headless-raid` and `siege-check` explained.
- 📷 screenshots: archers on a lookout, on a log tower and on a stone wall walk; the general's view from a tower.

## Built (2026-12-21, branch `m7j-on-the-walls`)
- **A height layer in the sim** (`src/sim/walks.ts`). A tile is "high" when it is a finished stone wall (grade 1, a walk at 2.2 m) or a finished tower (floor by kind: fire lookout 5.4 m, log tower 4.1 m, stone tower 5.6 m; `WALK.deck`). A unit carries `up`, `climb` (ticks left) and `climbTo` (the tile it climbs to or from). Up top it may stand within 0.35 m of a high tile (`WALK.edge`), so men cross the corners of diagonal runs; off the deck it falls (`WALK.fall`, 15 hp), and if the wall or tower under it is destroyed it falls too.
- **The only ways up (answer 3):** a tower's ladder (about 2 s) and a stone wall's steps (about 1 s), climbed from a "foot": the open tile beside it on the keep's side, or any side of a tower that stands alone. Palisades have no walk, so on a log wall you go up only at its towers. Up top men walk along the walk and onto joined towers (`deckNext`, a search over joined high tiles); `wayUp` and `wayDown` find the nearest way up or down.
- **The tower's kind moved into the sim** (`src/sim/towerKind.ts`, shared with the render's `towerLook`): alone a lookout, among palisades only a log tower, with any stone beside it the stone tower.
- **Who goes up (answer 1):** archer squads and the general. On a walls order, an archer squad takes posts up top first (3 a tower, 1 a stone wall tile, those with a way up), then ground posts; spearmen and swordsmen keep their ground posts as before.
- **What height gives (answer 2):** an archer up top shoots a third further (`WALK.rangeUp`; 22 m → 29 m), his arrows start from his floor, and he doesn't step back from raiders (none can reach him). Raiders' swords don't reach men up top (`raiderFoe` and `raiderVsGeneral` pass over them), and the crowd doesn't push between men up top and men below. Raiders still break the wall or tower under them.
- **Empty towers (answer 4):** a tower still shoots by itself as before; men up top add their own arrows.
- **Costs (answer 5):** a lookout or log tower 30 wood and no stone (`WALK.woodTower`); the stone tower 20 wood + 10 stone as before (`costOf(s, kind, x, y)` reads the tower's kind where it goes). The build bar shows both.
- **The general (first person):** walk into a ladder or the steps from the inside and he climbs; at the edge of the walk or the tower's floor, walk on at a way down and he climbs down; elsewhere the parapet holds him. Up top his blade doesn't reach the ground; his bow shoots from the floor, and his arrows clear the parapet. The camera sits on the floor (`feetAt` in `unitView.ts`). Let go of him and he climbs down and walks home.
- **Drawn:** people up top stand on the floor over the building's footing and ease up and down a climb; stone walls get stone steps against the inside face every 4th tile (`wallStairs` in `buildings.ts`). The towers' models are 7c's.
- **Save v15** (`up`, `climb`, `climbTo` on units); v14 → v15 migration with a test (7d took v14).
- `tools/walks-preview.ts`: software renders into `milestones/7j-shots/`.

## Results
- `npm test`: all pass (7 new in `test/walks.test.ts`: floors, costs, the general climbing and held by the parapet, no reach from below and falling when the floor goes, who goes up on a walls order, the range bonus, the migration); typecheck and build clean.
- `headless-raid 20 12` by day and night and `siege-check 8 40 --quick`: the same outcomes as `main` (keep hp 810.8 by day, 690.6 at night; 12/12 as expected). Nobody in those runs climbs: the towns' towers shoot by themselves, and raiders don't climb until M8.
- `squad-check 6`: A–H and the determinism run pass as before, and two new set pieces pass:
  - **J archers on a stone wall walk** vs behind a palisade: up top 100% of the time (0% on the palisade, which has no walk), killed 12 vs 12, lost 0 vs 0, wall damage 0 vs 69.
  - **I archers in towers** (two lookouts, a band of 40): up top 100%, killed 40 vs 40, archers lost 0 vs 18 on the ground, keep damage 353 vs 459.
- `year-runner 20 5`: PASS, 20/20 towns lost nobody to hunger and 20/20 raised their camp to a keep; the curves didn't change, since the bot mayor builds no towers (raids are off in its runs).
- 📷 `milestones/7j-shots/` (software renders, not the game's real look): `up-lookout.png`, `up-log-tower.png`, `up-stone-walk.png`, `up-stairs.png`, `up-general.png` (his eyes from the stone tower, and from outside), `up-raid.png`.
