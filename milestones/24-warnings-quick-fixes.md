# 24: Warnings and quick fixes

Row in `GAME_DESIGN.md`. Branch `m24-warnings`. Opus 5.6, medium effort. Either Duet or the PC. **Built 2026-12-27 by Duet**, owner playtest to come. Findings behind it: `milestones/23-three-reviewers.md`, entries A1, A2, Q6, Q7, Q8.

## The owner asked for
Picked from the reviewers' lists on 2026-12-27: A1, A2, Q6, Q7 and Q8.

## Scope
1. **Alarm at the main building (A1).** On the first blow: an alarm sound, a red banner "They are at the keep!" (or camp, hall, manor) that jumps there when clicked, and a health bar while it is being hit. The game drops to 1×. When it falls, the camera goes there.
2. **The right name in the fire message (A1).** "Fire! The keep is burning" is said of a camp too.
3. **Demolishing an outpost no longer sends the raid home (A2).** They go home only if they brought it down themselves.
4. **The day of the season (Q6).** "Spring, day 2 of 3 · year 1", with the days to winter in its tooltip, and one message on the last day of autumn: "Winter tomorrow: food for 8 days, wood 210".
5. **Build tabs that stay put (Q7):** the tab row keeps its place, only the buttons under it change.
6. **Esc closes Stores and Happiness (Q7)** before it opens the pause menu.
7. **A key home (Q8):** to the main building, and pressed again back to where you were. Shown and changeable on the Controls page. Double-clicking a squad in the Army panel moves the camera to it.

## Answers (owner, 2026-12-27: "A for all five")
1. **Raiders whose outpost you demolish go for the nearest building in that region,** else the main building.
2. **The game slows to 1× when a band is spotted and when the main building is first hit,** with a switch in Settings.
3. **Backspace goes home** (the "delete" key on a Mac), and back again.
4. **The main building gets no extra health.** Its strength belongs with 28's and 29's balance check.
5. Duet may read the private skills repo.

## What is built where
- **Rules:** `combat.ts`: `damageBuilding` (`s.keepHit`, the `keepHit` event), `nameOf` (also in `fire.ts`). `seat.ts`: `seatNow`. `raiderTactics.ts`: `retarget`, called from `combat.ts` and `build.ts` (`demolish`). `clock.ts`: `dayOfSeason`, `daysToWinter`. `larder.ts`: `foodDays`. `economy.ts`: the `winter` message. Numbers: `KEEP_ALARM`, `BAND.brought` in `config.ts`.
- **Words, no DOM:** `src/ui/warnWords.ts`: `clockWords`, `keepAlarm`, `SlowDown`.
- **HUD:** `hud.ts` (`.keep-alarm`, `.build-drawer`, `closeStores`), `style.css`. Sounds: `keepHit`, `winter` in `src/audio/ears.ts`.
- **Home key:** `src/game/homeKey.ts`, `home` in `binds.ts`. `camera.ts`: `aim`, `glide`. `main.ts`: `watchTown`, `mainAt`, the Escape branch.
- **Setting:** `slowForRaids` in `src/core/settings.ts`, its switch in `settingsPages.ts`.

## Notes
- "First blow" means the first in a while, or the alarm repeats with every axe stroke: say it again only after a quiet spell.
- The slowdown is the player's speed, not a sim rule: the state hash must not depend on it.
- `newRaid` keeps one `target`: re-aiming must also refresh the band's paths.
- Backspace is not on `keyTaken`'s list; make sure it still deletes in the town-name box.
- Reuse a sound the game has for the alarm (`hornTown`, `hornRaid`). Nobody can hear it here: list it for the owner.
- State changes bump `SIM_VERSION`. No migration is needed before 1.0.

## Out of scope
Message history (26), what lost land does (28), the general's compass (30), balance.

## Done when
- Tests: the alarm event comes once per attack; the fire message names a camp; a band whose target was demolished picks a new one, and one that burnt it goes home; the clock's words for each day; the new key in `test/binds.test.ts`.
- The tab row's place measured the same on every tab at 1280×800, and no text cut off.
- `npm test`, typecheck and build, once at the end; same-seed, save and purity tests among them.
- 📷 The alarm with its health bar, the clock, the build bar on two tabs.
- 25's notes file written, with its questions.
- **Owner playtest:** let a small raid reach your main building. Did you notice in time, and does the alarm sound right?

## Result
Built as answered. Save version 48; saves from 45 on still open.
- **The alarm:** the raid horn once per attack (again after a quiet minute), the red banner "They are at the manor!" with the health left, which goes 12 seconds after the last blow. A click on it goes there. When the main building falls, the camera glides to it.
- **1× speed** comes once for each band as it is first seen and once for each alarm. You can speed up again straight away. Settings, View and help: "Slow down for raids".
- **A band goes home only if it brought its target down:** one of its men within 20 m of it, or a catapult with the band. Otherwise it picks the nearest finished building it can reach in that region, else the main building.
- **The clock:** "Spring, day 2 of 3 · year 1", with the days to winter in its tooltip. On autumn's last morning: "Winter tomorrow: food for 3 days, wood 156."
- **Tabs:** the row sits in the middle of the bar and stays there; only the bar's width and the tools under it change. Demolish now stands beside the tabs, not at the bar's far end.
- **Esc** closes Stores, then Happiness, before the menu. **Double-click a squad** in the Army panel to go to it.
- **On the Controls page** a key is cleared with Backspace, but Backspace itself can be a key now: on the home row, clear it with Delete.

**Checked:** typecheck, build, every test file. One test fails, and failed on `main` before this milestone too: `test/viewModel.test.ts`, "src/data/generalGear.ts is what its builder makes". The tab row measured on all 8 tabs at 1280×800: the same place each time (339 px from the left, 669 px down), no text cut off.

**How it was measured and drawn:** Duet had no browser. The pictures in `24-shots/` are the game's own 3D code drawn in software, with the game's own HUD code and style sheet laid over it by a print engine (WeasyPrint), which can't size boxes to their content: those widths were given by hand. So the layout still wants one look in a real browser.

**Not checked:** anything by hand in a real browser (the banner's click, Backspace, Esc, double-clicking a squad, the camera's glide), how the alarm sounds, frame time.

**Owner playtest:** let a small raid reach your main building. Did you notice in time, and does the alarm sound right? It is the same horn as when a band is spotted, so say if you mix the two up. Also press Backspace twice, and click through the build tabs.
