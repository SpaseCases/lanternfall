# Milestone 7n: Ballistas and catapults on towers (☁🖥 Duet or PC, 📷)

Notes written on the PC, 2026-12-21. Goal and done-when: `GAME_DESIGN.md` row 7n. Goes after 7m (its stair tower carries the catapult) and before 8, because it changes how strong the defence is.

Owner, 2026-12-21: "Make ballistas, catipults, etc that you have to place on towers". Which towers: a ballista fits any stone tower, a catapult needs the wider 2×2 one, wooden towers stay for archers.

## Rules
- **An engine is placed on a finished tower,** never on the ground. It shares the tower's fate: when the tower falls, the engine is lost.
- **Ballista:** small or stair tower. A heavy bolt, far and straight, goes through a line of men and hurts engines most.
- **Catapult:** stair tower only. A slow, high shot that hits everyone in a small circle, with a dead zone close to the wall.
- **Light counts** (7i): at night an engine sees no further than an archer does.
- The tower's own arrows and the men on it stay, with fewer posts when an engine takes the roof. The top of the stairs must stay clear, so the roof needs a drawing before the model.
- **The models and shots are shared with the raiders' engines in 8a** (their catapult and trebuchet), so put them in a file of their own.

## Design (built on the recommended answers; the owner was asked and hadn't answered)
- **State:** `engine` on the tower's `Building` (kind, aim, load, last shot, target), crew in its `workers`/`staff`, shots in `s.shots`; save version 18. Sim: `src/sim/engines.ts`; numbers: `ENGINE` in `config.ts`.
- **Small stone tower:** the ballista stands in the middle and takes all three archers' posts; the two of the crew stand behind it and turn with it. A ballista or a brazier, not both. Nobody passes over that tower, and the general can't climb it.
- **Stair tower's roof** (plan's own turn, metres from the middle): engine at (-0.8, 0.8), nothing of it below head height further out than 0.92; crew at (0.4, 1.2) and (0.32, -0.32); archers keep (1.1, 1.2) and (-1.15, -1.15). The way from the stairs' head runs between the engine and the rails. The flagpole moves out into the parapet's corner (on the small tower too). `test/engines.test.ts` walks every way.
- **Crew:** a job like any other, right after the farms. On the horn they climb up; no shot without both. Between raids they build and haul like anyone whose job has nothing to do.
- **Ballista:** nearest thing to a straight line; aimed so it comes down past its mark, through everyone on the way. It can't point steeply down, so it has a small dead zone too. **Catapult:** fixed time in the air, aimed where the mark will be, picks the thickest bunch.
- **Bandits** sitting at their camp aren't shot at from further than a tower's own arrows reach.

## Checks
- Tests: placing (which tower, unfinished, taken), range and dead zone, a bolt through a line, the circle, ammunition running out, crew lost, tower destroyed, save bump, same seed same shots.
- `headless-raid` with and without engines over 20 seeds: write down how much each engine is worth, for 8 and 9k.
- `clip-check` on both engines, still and through a whole shot, on both towers.
- 📷 each engine loading and firing, close up and from above; a bolt and a stone in flight; both on a wall in a raid.
- Owner playtest: break up a raid with one of each.

## Questions (each has a recommended answer; silence keeps it)
1. **What else besides the two?** Recommended: nothing more here. Fire shot for both comes with 7r (fire), instead of a third engine. The other choice is a cauldron of boiling oil on a tower beside the gate.
2. **Who works them?** Recommended: two villagers each, assigned like any job. They climb up when the horn sounds and it can't fire without them.
3. **Cost and ammunition?** Recommended: ballista 40 wood + 10 iron, a bolt costs 1 wood; catapult 80 wood + 20 stone + 20 iron, a shot costs 1 stone. 7n tunes them.
4. **Can the general fire one himself?** Recommended: yes, the ballista, but built in 9 on the PC, where the feel can be checked.
