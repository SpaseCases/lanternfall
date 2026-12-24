# Milestone 9h: Weather (☁🖥 Duet or PC, branch `m9h-weather`)

Goal and done-when: `GAME_DESIGN.md` row 9h, and "Weather" in its design part (`grep -n "Weather"`). Opus 5.6 medium. 📷 Sends screenshots: clear, cloudy, rain, storm and snow from above and at eye level; a storm with the weather switch off. Two sessions if it gets long: the sim with its tests, then drawing and UI.

## What's already there (after 9g)
- **Fire** (`src/sim/fire.ts`): `setAlight(s, x, z, heat)` is the one way in, made with lightning in mind; `burns` says how well a building burns; `accidents` shows the daily dice pattern.
- **Tower range** is `towerRange(b)` in `src/sim/upgrades.ts` (20 m, 25 m built up): storms shorten it there.
- **Events hashed from the seed and a count** (`src/sim/townEvents.ts` `drawEvent`), so they don't shift the sim's random numbers. Weather should do the same.
- **Sky, haze and light:** `src/render/scene.ts`; the hook has `viewClock` and `viewSeason`, and weather needs its own (`viewWeather`).

## Checks
- Tests: same seed, same weather; the switch leaves the state hash unchanged; rain puts out fires; strikes and their fires counted over 20 seeds; save bump.
- `headless-raid` with and without a storm. Frame time in heavy rain, one reading. No `year-runner` (`CLAUDE.md`), whatever the row says.

## The owner's answers (2026-12-23): the recommended one each time
1. **How often:** mostly clear; rain about one day in five, one or two storms a season outside winter, snow on several winter days.
2. **In a fight:** a storm takes a fifth off shooting range, heavy snow a fifth off everyone's speed, raiders too. Never the reason you lose.
3. **Lightning:** a few strikes a storm, mostly trees and tall buildings; rain puts most fires out.
4. **Warning:** a small sign by the clock with today's and tomorrow's weather, and the sky darkens first.

## Where things are
- `src/sim/weather.ts`: every rule. `spellOf(seed, day)` (a day's weather, from the seed alone), `weatherNow`, `raining`, `soaked`, `rangeIn`, `inPlainSight`, `paceIn`, `strike`, `stepWeather`, `skyAt` (0..1 for the drawing), `forecast`. Numbers: `WEATHER` in `config.ts`. State: `weather` (held by tests and tools, else null), `strikes`.
- Used by: `combat.ts` `stepTowers`, `army.ts` `nearestFoe` and the banner's step, `raiderTactics.ts` `markOf`, `units.ts` `applyInput`, `general.ts`, `ride.ts`, `fields.ts` `tend`, `fire.ts` `burnBuilding` and `dryness`.
- `src/render/weatherView.ts`: rain, snow, bolts. `scene.ts` `setWeather`: sky, light, haze. `veil.ts` `setGroundWeather`: cloud shadows and wet ground.
- `src/ui/weatherWords.ts`: the sign by the clock. Setting `weather` in `core/settings.ts`.
- `src/render/city/roofSnow.ts`: snow on buildings (`openSky` per model, `snowy` per material, `setRoofSnow`).

## Result (2026-12-23, on the PC)
Built: all of the above, plus **snow on the buildings** (owner, during the build): a patchy dusting all winter, thick after snow falls, thinning over the next day. Save version 40 (older saves are refused).

**Checks:** 72 test files, typecheck and build pass. No page errors in the production build (Chromium).
- **Weather over 40 seeds, 6 years:** within the owner's numbers (a test holds them); something falls less than a quarter of the time.
- **Lightning, 20 seeds, 66 storms:** 244 strikes, 160 fires, no building lost, at most 8 trees in one storm, with nobody fighting the fires.
- **`headless-raid 20 12` (`--weather=`):** clear 811 keep hp left, storm 746, heavy snow 863; every raid beaten in all three. At night against 20 raiders (10 seeds): 140 clear, 70 in a storm.
- **Frame time** (medium, 1280x800 at pixel ratio 2, CPU 4x slower, test town): 8.9 ms clear, 9.3 storm, 9.8 heavy snow. Taken before the roof snow was added, on this PC's graphics card.

**Failed on the way, fixed:**
- A flat fifth off tower range lost the keep in 6 of 20 storm raids: a tower 19.8 m away could no longer reach men at the keep. Now a man who stands and hacks or shoots is hit at full range (`inPlainSight`).
- Lightning struck a new town's only tall building again and again; the share now grows with the number of tall buildings.
- Snow ended along diagonals on roofs and yard floors (owner: "Big clipping issues on the roofs").
- `forestView.test.ts` counts trees, and lightning burnt one: its weather is held clear.

**Assumed:** the first day is always clear; a storm shortens raiders' range too; engines keep their range; light snow is only looks; crops grow 25% faster on wet ground; scripted test towns have no weather.

**Not checked:** thunder (there is no sound yet); the feel of a storm raid; frame time with the roof snow, and on a MacBook; crops and balance over years (9k).

**Owner playtest:** a storm raid. Is it noticeable but fair? Is the storm too dark, and the rain too thick or thin?

Pictures: `milestones/9h-shots/`.
