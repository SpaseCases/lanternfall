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

## Open questions (each has a recommended answer; silence keeps it)
1. **How often is the weather bad?** Recommended: mostly clear; rain about one day in five, one or two storms a season outside winter, snow on several winter days.
2. **How hard does a storm bite?** Recommended: archers and towers shoot a fifth less far, heavy snow slows everyone by a fifth, raiders too. Noticeable, never the reason you lose.
3. **How dangerous is lightning?** Recommended: a few strikes a storm, mostly trees and tall buildings; the rain puts out most fires before they spread.
4. **Do you get a warning?** Recommended: a small weather sign by the clock with tomorrow's weather, and the sky darkens before a storm.
