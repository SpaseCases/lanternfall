# 24: Warnings and quick fixes

Row in `GAME_DESIGN.md`. Branch `m24-warnings`. Opus 5.6, medium effort. Either Duet or the PC. Findings behind it: `milestones/23-three-reviewers.md`, entries A1, A2, Q6, Q7, Q8.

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

## Open questions (ask first, recommended answer first)
1. **You demolish an outpost while raiders march on it. What do they do?** A: go for the nearest building in that region, else the main building. B: you can't demolish it while they march on it.
2. **When does the game slow to 1× by itself?** A: when a band is spotted and when the main building is first hit, with a switch in Settings. B: only when the main building is hit. C: never.
3. **Which key goes home?** A: Backspace (the "delete" key on a Mac). B: another free letter.
4. **Should the main building also be tougher?** A: no, only the warnings; its strength belongs with 28 and 29's balance check. B: yes, about half again as much health.

## Where things are
- **Falling and names:** `src/sim/combat.ts`: `damageBuilding` (says `keepFallen`; it already picks the right name from `SEAT.names`), `NAMES`. `src/sim/fire.ts`: `catchFire` and `burnDown` use `NAMES[b.kind]`: share the seat's name with `damageBuilding`.
- **The raid's target:** `src/sim/raids.ts`: `stepRaids` (sets `leaving` when the target is gone), `newRaid`. `src/sim/territory.ts`: `onRemoved`. `src/sim/build.ts`: `demolish`.
- **Events:** `EventType` in `src/sim/types.ts`; sounds by event in `src/audio/ears.ts`; colours of messages in `src/style.css` (`.toast.…`).
- **Banner words:** `src/ui/siegeWords.ts`. **Clock, tabs, messages:** `mountHud` in `src/ui/hud.ts`; `.build-tabs` in `src/style.css`.
- **Keys and speed:** `src/game/binds.ts` (`ACTIONS`, group "Overhead"); `src/main.ts`: the key handler (its Escape branch), `setSpeed`, `nextBand`. `src/game/camera.ts`: `focus`. `src/ui/happinessPanel.ts`: `hide`.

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
