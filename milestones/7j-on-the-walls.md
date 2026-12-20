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

## Questions for the start of 7j (with a recommendation each)
1. **Who can go up?** Archer squads and the general only (recommended: spearmen and swordsmen hold the ground behind the gate); or every squad.
2. **What does height give?** Archers on a tower or wall walk shoot a third further and can't be reached by raiders' swords (recommended); or the same range, only safety.
3. **Wall walks too?** Stone walls get a walk on top that men can stand on, reached by steps from inside; palisades only at their towers (recommended, since a log wall has no room to stand); or towers only.
4. **Empty towers?** A tower with nobody on it still shoots by itself as now, and men up top add their own arrows (recommended); or towers only shoot when manned.
5. **Wooden towers cost wood only?** The lookout and the log watchtower 30 wood and no stone, the stone tower as now (recommended, so a wooden town needs no quarry for towers); or one cost for all three.

## Checks to plan
- Tests: up and down only by ladders and steps; a unit up top isn't hit by melee from below; range bonus; a tower clipped onto a wall keeps the wall walk joined on both sides; save version bump.
- `squad-check` gains "E man the walls" with archers on a wall walk, and a new "archers in towers" set piece over 6+ seeds; `headless-raid` and `siege-check` explained.
- 📷 screenshots: archers on a lookout, on a log tower and on a stone wall walk; the general's view from a tower.
