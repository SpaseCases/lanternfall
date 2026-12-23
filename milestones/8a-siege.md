# 8a · The siege

Branch `m8a-siege`. Row: `GAME_DESIGN.md`, 8a. Opus 5.6, high. Merge 8 first.

## Answers (owner, 2026-12-22, all as recommended)
1. **Great Siege in year 5.** A siege every winter, each bigger; the fifth is the Great Siege: survive it and you win. (The design said year 8 to 10.)
2. **A siege lasts 2 to 3 days:** they camp out of range, build their engines, then assault, so you can ride out at them.
3. **Ladders:** raiders climb onto the wall walk and fight there; your men can push a ladder down while nobody is on it.
4. **The trebuchet** stands beyond every engine you own: only riding out stops it.

## From 8
- Bands, roles and phases: `src/sim/raiderTactics.ts`; the year's plan: `raidPlan` in `config.ts` (winter is left empty for this).
- The bot mayor builds no towers or squads and loses every level to the first raid on day 6 (`raid-check --live=14`). The row wants it to win some games, so it has to learn to defend first.
- `siege-check`'s lone-ram runs all say NOT AS EXPECTED, and did on `main` before 8. Look at that before building on the ram.
- Every fire goes through `setAlight` (`fire.ts`): burning pitch too. Things in flight: `src/render/missiles.ts`.

## Status
**Built (2026-12-22), parts A and B, on `m8a-siege`. Owner playtest to come: one winter siege.**

### Result (part B)
- Engines, ladders, climbers, camp, wrecks, enemy stones, the siege line and the won screen are drawn. Pictures: `milestones/8a-shots/`.
- Owner, on the first pictures: "Make them all look better except the trebuche", "The camp looks good", "Maybe have the camps be more varied actually". So the ram, siege tower and catapult were built again (spoked wheels, patched hides, shields, banners, a bronze ram's head, a horned skull); the trebuchet is as it was; the ladder's shape is as it was too. Camps come in four layouts that take turns by winter (`src/render/siegeCamp.ts`: arc, ring, rows, clans), with six kinds of tent, gear and five sets of cloth colours.
- **A bug from part A, found while taking pictures:** 22 of the Great Siege's 50 men never made camp. Their own way in passed the camp too far off, so `bandBrain` sent them on to the town, and they brought the keep down while the rest were camping. Now whoever is on the way walks to the camp (`goTile`); `test/siege-camp.test.ts`. Small sieges didn't have it.

### Checks (part B, after the fix)
- `npm test`, typecheck, build, `siege-check` with all 8 set pieces, `squad-check` (16 of 16), `headless-raid` (20 seeds): pass.
- Bot mayor to the Great Siege, run again: Easy 6 of 6, Normal 9 of 12 (lost 1, 4, 6), Hard 0 of 6. The same as part A: the bot has no walls, so the camp changes little for it.
- `army-motion check --clips=climb`: raiders clean; the brute's and chief's gear overlaps a leg, skirt or helmet by 4 to 7 cm. Left.
- Browser, production build, 1280x800 at pixel ratio 2, no CPU slowdown: 154 fps, 241 draws, 4.1M triangles, JS 3.5 ms, GPU 3.4 ms in the middle of the assault.

### Not checked (part B)
- The ram swinging at a gate wasn't seen in the game (in the sieges looked at, the axes opened a wall first and it went through). The set piece checks its rules, the model sheet its looks.
- Wrecks, a ladder being pushed over, and the "ring", "arc" and "clans" camps weren't looked at in the game (the layouts were, in the model sheet). `clip-check` doesn't know the siege models.
- No reading at 4x CPU slowdown (11a). Ordinary raid bands may have the same stray men while they gather (30 s at most): look in 9k.

### Checks (part A)
- `npm test` (46 files), typecheck, build, `headless-raid` (20 seeds), `squad-check` (16 of 16), `raid-check` (seeds 1-3, years 2 and 4: cost 551 / 1010 / 2063 easy to hard): pass.
- `siege-check`: layouts as expected, lone rams 12 of 12. Set pieces all ok: ladders 5 men inside; a ladder pushed over and a fight on the walk; ram through the gatehouse in 123 s; siege tower at the wall after 93 s, 10 men over in 40 s; catapult through a stone wall in 94 s; trebuchet at 63 m (your engines reach 44 m); siege tower destroyed by ballistas on its way; trebuchet ridden down by 12 cavalry.
- Bot mayor to the Great Siege (`raid-check --live=42`): **Easy won 6 of 6 (seeds 1-6), Normal 9 of 12 (seeds 1-12; lost 1, 4, 6), Hard 0 of 6 (seeds 1-6).** 9k's targets are 80 / 50 / 20%.

### Not checked
- The bot builds no walls and hardly any squads, so its games never test ladders, rams or siege towers against a wall. Only the set pieces do.
- Nothing has been looked at in the browser, and no frame time was read.

### For 9k
- Normal is easier for the bot than the target and Hard is harder.
- Villagers stay sheltered while a broken band is still running home, which costs work.
- The bot is short of wood because the woods are far.

## Seam
Part A: rules, tests, set pieces in `siege-check`, the bot mayor. Part B: models, drawing, screen (win screen, siege line), pictures.

## Design (part A)
- **Schedule:** `raidPlan` gives one siege each winter (`siege: true`), year 5's is `great`. It arrives on winter's first afternoon, camps the night, assaults the next morning, and gives up a day and a half later. The last autumn raid moves to the small hours so the two don't run together.
- **Who comes:** `siegeForce(year)` in `config.ts`: men and engines by year. Year 1 ladders only; ram from 2; siege tower and catapult from 3; trebuchet from 4; two of most in year 5.
- **Engines are units of kind `ram`** with `Unit.engine` saying which, so towers, engines, soldiers and the general already fight them. `timer` > 0: still being built in camp.
- **Camp:** `SIEGE.clear` m from every wall and tower, beyond every engine's range. The trebuchet never leaves it.
- **Ladders** (`SimState.ladders`): a wall tile and the ground tile outside it. A siege tower that has docked is an entry too, one that can't be pushed.
- **Winning:** the Great Siege over and the keep standing gives `outcome: 'won'`; the command `playOn` carries on.
- **Lone-ram runs in `siege-check`:** not a ram bug. Since 7p buildings wear with time and the check counted wear as ram damage.

## Where things are
- `src/sim/siege.ts` (new): camp plan, engine brains, ladders, climbers, enemy stones' marks.
- `src/sim/raids.ts`: `stepSchedule`, `spawnFrontierRaid`, `newRaid`, `stepRaids`, `endRaid`. `src/sim/raiderTactics.ts`: `planBand`, `stepBand`, `bandBrain`, `attack`.
- `src/sim/engines.ts`: `flyStone`, `loose`, `stepShots`. `src/sim/fire.ts`: `stepPools`.
- `src/sim/army.ts`: `raiderFoe`, `soldierBrain`, `nearestFoe` (fights up top). `src/sim/walks.ts`: `stepWalks`, `heightOf`, `climbTicks`, `walkTop`.
- `src/sim/sim.ts`: `step` (order of business), `applyCommands`. `src/sim/units.ts`: `ramBrain`, `applyInput`.
- `src/sim/bot.ts`: `buildNext`. `tools/siege-check.ts`: `ramRuns`.
- `tools/siege-pieces.ts`: the set pieces (`besiege` sets one up); `siegeFort` in `src/sim/town.ts` is their town.

## Part B plan
1. **Models** in `src/render/engineModels.ts`, reusing its parts: the ram as it is now or better, siege tower, catapult, trebuchet, ladder. Each also half built (`Unit.timer` > 0 in camp). Dark timber and hide, so they read as the enemy's from above.
2. **At work:** `Unit.engine` picks the model; `attackCd` drives the throwing arm; `dest` and `plant` give the facing; a docked tower's bridge is down.
3. **Ladders and climbers:** `SimState.ladders` (up, or lying after a push), men climbing and men on the walk (`Raid.climbs`).
4. **The camp:** tents, fires and timber piles where the army stands.
5. **Enemy stones** in `src/render/engineView.ts`: shots with `foe` set have their own flight times, and the view's progress uses `ENGINE.catapult.flight`. Enemy pitch pools have `pools[].foe`.
6. **Screen** (`src/ui/hud.ts`, the raid line and end screen; `src/main.ts`): the siege line (camped, building, assault), and a won screen with "Play on" that sends `playOn`.
7. **Pictures into the chat:** each engine close up and at work, and a whole siege from above. Then the owner playtest: one winter siege.
8. **Before finishing:** open questions for 8c in `milestones/8c-warlords.md`, the ✅ on row 8a, the checks in `CLAUDE.md`.

## Where things are (part B)
- `src/render/siegeModels.ts` (new): `SIEGE_PARTS` (every piece as parts), `throwLook` (a throwing arm from `attackCd`), `siegePieces` (where each piece is at a moment; `built` below 1 leaves pieces out and adds a timber pile).
- `src/render/siegeClimb.ts` (new, pure): `wallAt` (the drawn wall by a ladder's tile), `climbOn` (where a raider on a ladder or in a siege tower is drawn), `dockAt`, `ladderTilt`.
- `src/render/siegeView.ts` (new): draws engines, ladders, the camp and wrecks; `unitView.ts` calls it (`begin`, `engine`, `finish`).
- `src/render/siegeCamp.ts` (new, pure): `campPlan`, the four camp layouts.
- `src/render/wallWalk.ts` `wallFace`: the nearest drawn wall, palisades too, with the way out of it.
- `src/render/motion.ts` `place` (climbers, engine sizes), `src/render/unitView.ts` `feetAt`, the raider branch (clip `climb`).
- `src/render/engineView.ts` `lift`: flight times of enemy stones; big stones.
- `tools/people/army/clips.ts` `specs`: the raiders' `climb` clip; `src/data/armyClips.ts`; baked by `tools/bake-army.ts`.
- `src/ui/siegeWords.ts` (new): `raidLine`; `src/ui/hud.ts`: the raid panel and the end screen (`playOn`).
- `tools/siege-shots.ts` (new): the pictures without a browser. `src/main.ts` `loadTown('fort')`, `spawnRaid({ siege })`: dev hook.
