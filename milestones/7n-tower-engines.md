# Milestone 7n: Ballistas and catapults on towers (☁🖥 Duet or PC, 📷)

Built on the PC, 2026-12-22, branch `m7n-tower-engines`. Goal and done-when: `GAME_DESIGN.md` row 7n. Goes after 7m and before 8, because it changes how strong the defence is.

Owner, 2026-12-21: "Make ballistas, catipults, etc that you have to place on towers". While it was being built, 2026-12-22: "Make the engines bigger, they should take up the whole tower" · "Should they have their own bigger towers?" · "Make them so you can add them to empty towers. Are you doing engine specific towers or no?" · "Don't worry too much about clipping that can't be seen".

## Rules
- **Engines have a tower of their own, built empty.** The engine tower (key H): stone, 2×2 tiles, 30 wood and 60 stone, 1400 hp, from the manor. It stands in a stone wall or by itself. Click it, or use keys U and I, to put a ballista or a catapult on it, take it off, and swap. Small towers and stair towers don't take engines. (The plan was the other way round; the owner's comments above changed it.)
- **The engine fills the roof** and turns inside the parapet. When the tower falls, the engine is lost.
- **Two of the crew,** a job like any other, all year. On the horn they climb the ladders on the town side; no shot without both. The panel can send them off. Between raids they build and haul like anyone whose job has nothing to do.
- **Nobody else goes up:** no archers, no general (he fires one in 9). **In a wall, an engine tower cuts the walk in two,** like a gate, so each side needs its own stair tower. The tooltip says so.
- **Ballista** (40 wood, 10 iron; 1 wood a bolt): 14 to 38 m, a bolt every 6 s. It goes through everyone in its line (60 each) and stops in a ram (110).
- **Catapult** (80 wood, 20 stone, 20 iron; 1 stone a shot): 15 to 44 m, a shot every 8 s, 2.8 s in the air, everyone within 2.6 m (40 each, a ram 60). It aims where the thickest bunch will be.
- **At night** an engine sees no further than an archer (7i). Bandits sitting at their camp aren't shot at from further than a tower's own arrows reach.

## Where it is
- **Sim:** `src/sim/engines.ts`; numbers in `ENGINE` (`config.ts`); ladders and the roof's four corners in `stairs.ts` and `walks.ts`; `engine` on the `Building`, `s.shots`, `s.bursts`; save version 18.
- **Drawn:** `src/render/engineModels.ts` (the pieces, shared with the raiders' engines in 8a), `engineView.ts` (engines, shots, dust, the crew's places, `ladderAt`), the tower in `city/stairTower.ts`; the panel in `src/ui/enginePanel.ts`.
- **Two new villager clips,** `wind` and `climb` (all 12 bodies baked again). `climb` is there for 8a's ladders too.

## Results
What each is worth, over 20 seeds (`headless-raid 20 <men> --stone --engines=… --rams=…`, daylight, the whole town in stone, no soldiers), for 8 and 9k:

| Raid | Engines | Damage to walls | Keep hp left | Keep fell |
|---|---|---|---|---|
| 40 men, 1 ram | none | 544 | 475 | 2/20 |
| | 1 ballista | 544 | 907 | 0/20 |
| | 1 catapult | 504 | 886 | 0/20 |
| | one of each | 518 | 972 | 0/20 |
| | 4 ballistas, 2 catapults | 76 | 1000 | 0/20 |
| 70 men, 2 rams | none | 752 | 0 | 20/20 |
| | 1 ballista | 751 | 217 | 7/20 |
| | 1 catapult | 806 | 479 | 4/20 |
| | one of each | 755 | 749 | 1/20 |
| | 4 ballistas, 2 catapults | 416 | 1000 | 0/20 |

**For 8:** six engines beat 70 men and 2 rams without a soldier. That's fine for a town that paid for them (12 villagers all year), but 8's bigger raids and 8a's engines should be tuned with them standing.

Checks: 15 engine tests (placing, crew, range and dead zone, a bolt through a line, the stone's circle, ammunition, night, a lost tower, the save, same seed same shots, the crew on the rungs) in the full suite; `clip-check` on every model, the test towns and both engines through a shot in three clans' looks; `squad-check` 11/11, `siege-check --quick` 12/12, `collision-check` on 3 towns with a raid; `year-runner 20 5` 20/20. `headless-raid` without engines gives exactly the numbers it gave before 7n.

Frame time (production build in Chromium, 4× CPU slowdown, 1280×800 at pixel ratio 2, 40 raiders and a ram in view, two runs each): 20.4 ms with two engines, 19.8 ms without; the runs themselves differ by 1.5 to 5 ms, so no difference shows in the frame or JS time. The graphics card does work more: 5.0 ms a frame against 3.6 (5.36 and 4.55, against 3.81 and 3.31), with 24 more draw calls. **Both are over 60 fps' 16.7 ms** in a raid this size at this slowdown: that isn't the engines' doing, but whether 7n's other changes or older ones add to it wasn't measured against `main`. 11a owns the frame rate.

Known and left: with room for only one ladder, the second of the crew may brush the engine on the way to their corner.

Pictures from the game (production build, 1280×800, most at pixel ratio 2) are in `milestones/7n-shots/`.

## Owner playtest
Break up a raid with one of each. Look at: whether the ladders and an empty tower read clearly; whether loading feels too slow or too fast; whether it's fair that an engine tower cuts the wall's walk; whether two villagers each all year is worth it.

## Questions (built on the recommended answers)
1. **What else besides the two?** Recommended: nothing more here. Fire shot for both comes with 7r (fire), instead of a third engine. The other choice is a cauldron of boiling oil on a tower beside the gate.
2. **Who works them?** Recommended: two villagers each, assigned like any job. They climb up when the horn sounds and it can't fire without them.
3. **Cost and ammunition?** Recommended: ballista 40 wood + 10 iron, a bolt costs 1 wood; catapult 80 wood + 20 stone + 20 iron, a shot costs 1 stone. 7n tunes them.
4. **Can the general fire one himself?** Recommended: yes, the ballista, but built in 9 on the PC, where the feel can be checked.
