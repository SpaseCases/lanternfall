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
