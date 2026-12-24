# Milestone 10: Saves, menus, HUD, settings (☁🖥 Either, branch `m10-menus-saves`)

Goal and done-when: `GAME_DESIGN.md` row 10. Sonnet 5.6 medium. Written at the end of 9l; nothing is built yet.

## The owner asked for
- "The whole UI in an aged medieval theme": parchment, ink and worn edges, matching 9s's cut-paper portraits, on every panel, menu, button and card. **Samples first** (2026-12-23): the same menu, HUD and card in a few styles, as pictures, and build the one they pick.
- The town events opt-out beside the difficulty ("It is opt out when you first make the town").
- Of 9s's first samples they said "be a little more crude and have them not as much in a box ... Also the paper background looks bad": start from the paper they accepted then (`src/ui/paper.ts`), not from a new one.

- **In-depth menus** (2026-12-24): full menus, not a bare title and pause screen; **graphics settings** with a switch that turns pixelation off (the `lowpoly` look in `look.ts`), its cost measured and said beside it; **several save slots** (pick, name, delete).

## Read first
- **Run `npm test` before anything else:** 9l was merged without it after its last change (`CLAUDE.md`, "Read first").
- `GAME_DESIGN.md` row 10; `node tools/outline.ts src/main.ts`; `grep -n "src/ui/\|src/start.ts" CODE_MAP.md`.
- `src/sim/migrate.ts` (tested, but nothing calls it yet) and `CLAUDE.md`, "Saves": no migrations while nobody plays.

## Open questions (for the question round)
1. **Which look?** Ask with the pictures, after the samples are made.
2. **How many save slots?** Five, each with its own autosave (recommended) · three · as many as they like.
3. **What does each difficulty say?** One line in plain words, such as "Hard: from the second year raids are about a quarter bigger, and food spoils faster" (recommended) · that and how often the test mayor wins · just the name.
4. **The build bar** (9k's finding 13: 28% of the screen at 1280×800): tabs by kind, one row of buttons (recommended) · smaller buttons, all shown · opened with a key.

## Scope
Two sessions:
1. **Saves and the new-town screen.** Autosave each season; slots to pick, name and delete; a refused old save says why. Difficulty, town events, house and crest on one screen before the first town.
2. **The look, menus and HUD.** Samples and the pick, then title and pause menus, graphics settings (the pixelation switch), build bar, resource bar, squad panel, first-time hints, hints for each main building level.

Not in it: tooltips and the help screen (10a), sound.

## Where things are
- `src/start.ts`, `src/game/newTown.ts`, `src/ui/housePicker.ts`: the house and crest are asked before `main.ts` loads, because they're baked into the models; "Start a new town" reloads the page. Put the difficulty and events there too.
- `src/main.ts`: `LEVEL` (`?level=`), `townEvents` (`?events=off`), `createState`.
- `src/sim/migrate.ts`: `migrate`, `OLDEST` (44), `OldSaveError`. Worn paths live beside the state: a save has to carry `packPaths` and give it to `unpackPaths` (`milestones/nature-look.md`).
- `src/core/settings.ts`, `storage.ts`; `src/ui/hud.ts` (HUD and build bar), `armyPanel.ts`, `buildingPanel.ts`.
- `src/sim/config.ts` `LEVELS`: what differs between the levels. The words on screen should read from it.

## Done when
- Save, load, same state hash (test); an old save is refused with its reason (test).
- `npm test`, typecheck, build; one look at 1280×800 and at 1204×753 (the Neo's size), one more after fixes.
- **Owner playtest:** start a Hard town with events off, play a season, close the tab, come back. Report anything lost, and any panel hard to read.
