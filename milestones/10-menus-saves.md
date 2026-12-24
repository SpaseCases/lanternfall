# Milestone 10: Saves, menus, HUD, settings (☁🖥 Either, branch `m10-menus-saves`)

Goal and done-when: `GAME_DESIGN.md` row 10. Opus 5.6 medium for both sessions (owner, 2026-12-24). **Session 1 (saves, new-town screen) is built; session 2 is next.**

## The owner asked for
- "The whole UI in an aged medieval theme": parchment, ink and worn edges, matching 9s's cut-paper portraits, on every panel, menu, button and card. **Samples first** (2026-12-23): the same menu, HUD and card in a few styles, as pictures, and build the one they pick.
- The town events opt-out beside the difficulty ("It is opt out when you first make the town").
- Of 9s's first samples they said "be a little more crude and have them not as much in a box ... Also the paper background looks bad": start from the paper they accepted then (`src/ui/paper.ts`), not from a new one.

- **In-depth menus** (2026-12-24): full menus, not a bare title and pause screen; **graphics settings** with a switch that turns pixelation off (the `lowpoly` look in `look.ts`), its cost measured and said beside it; **several save slots** (pick, name, delete).

- **Trackpad controls and key binds** (2026-12-24): a controls page with a trackpad option where nothing needs a right click (every right-click action also has a key with a left click), and key binds for the common actions, shown and changeable there.

## The owner's answers (2026-12-24)
- Sessions: "First half here, both opus".
- Five save slots, each with its own autosave.
- Difficulty: just the name (Easy, Normal, Hard), no explanation.
- Build bar: tabs by kind, one row of buttons at a time (session 2).

## Open questions
- None: the owner picked look A, inked paper (2026-12-24), from `milestones/10-shots/look-A.png` against torn parchment and oak.

## Scope
Two sessions:
1. ✅ **Saves and the new-town screen.** Autosave each season; slots to pick, name and delete; a refused old save says why. Difficulty, town events, house and crest on one screen before the first town.
2. **The look, menus and HUD.** Samples and the pick, then title and pause menus, graphics settings (the pixelation switch), build bar, resource bar, squad panel, first-time hints, hints for each main building level, the controls page (trackpad, key binds).

Not in it: tooltips and the help screen (10a), sound.

## Where things are
- `src/start.ts`: `ask` (list of towns, or straight to a new one when there are none), then `choose`, then `main.ts`. An address with `?house=` skips it all and is never saved.
- `src/game/newTown.ts`: `Play` (`town`, `slot`, `open`), `play`, `newTown`, `rulesInAddress`.
- `src/game/saves.ts` (pure): `TownCard`, `cardOf`, `packTown`, `openTown`, `refusal`, `SLOTS`. `src/core/saveStore.ts`: IndexedDB, cards apart from towns. `src/game/autosave.ts`: `createAutosave`, `saveMark`.
- `src/ui/townList.ts` (`pickTown`), `housePicker.ts` (`rules`: name, difficulty, events), `townList.css`. The old dark look: session 2 re-dresses them.
- `src/main.ts`: `home` (only the player's own town is saved, not one the dev hook put in), `autosave`, `hud`'s `leave` (saves, then the list of towns: the pause menu can call it), `hud.say`.
- For session 2: `src/core/settings.ts`; `src/ui/hud.ts` (HUD and build bar), `armyPanel.ts`, `buildingPanel.ts`, `paper.ts`; `keys` in `main.ts`. Right clicks: `src/game/orders.ts` (lines, attack), `src/core/pointerOrbit.ts` (turning), `src/game/firstPerson.ts` (block).

## Session 1: result (2026-12-24)
- **Saves by itself** when founded, at each season's start, when won or lost, and when the page is hidden or closed. A town opens paused; if it was saved in the general's eyes, he's let go and the view is overhead.
- A new town is 0.96 MB of JSON and took 8 ms to write out on this PC (not measured with the CPU slowed).
- An old save stays in the list, greyed out with its reason, and can be deleted. There is no migration (nobody plays yet).
- Checked: `test/saves.test.ts` (same hash and paths after loading, and two days later), all unit tests, typecheck, build. In the browser at 1204x753: found, leave, come back (same hash), rename, delete, old save, end screen.
- **Not checked:** a whole season played by hand; closing the tab for real, as opposed to leaving the page; Safari; the same town open in two tabs (the last one to save wins); a full browser store.
- Assumed: the crest stays a second step after the one screen with name, difficulty, events and house. There is no way back to the towns from a running game but reloading the page, until the pause menu.

## Done when
- Save, load, same state hash (test); an old save is refused with its reason (test).
- `npm test`, typecheck, build; one look at 1280×800 and at 1204×753 (the Neo's size), one more after fixes.
- **Owner playtest:** start a Hard town with events off, play a season, close the tab, come back. Report anything lost, and any panel hard to read.
