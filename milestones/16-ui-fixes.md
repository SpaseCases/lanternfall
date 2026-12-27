# 16: UI fixes

Row in `GAME_DESIGN.md`. Branch `m16-ui-fixes`. Sonnet 5.6, medium effort. Either Duet or the PC. Built by Duet 2026-12-27 on `m16-ui-fixes-cda9zm` (the only branch its session could push to).

## The owner asked for
- "There are some ui glitches as well": text overlaps or is cut off, panels cover each other, things flicker or stay stuck. Which screens: not said, 16 finds them.
- "fix the hot keys as they often overlap with the name of the building" (the build bar)
- "rename the animals tab to food"
- "an indicator of how many people are unhoused"
- "make the ruler descriptions shorter and differentiate the walls note"
- "make it so the weapons you don't have aren't grayed out but instead aren't there at all"

## Where things are
- **Build bar:** `src/ui/hud.ts` (`mountHud`: the key stands inside the name, `slips` holds the messages and `why`, `storesAt` holds the stores sheet), `src/style.css` (`.build-tools`, `.toasts`, `.stores-at`, `.side-panels`).
- **Tab names:** `TABS` in `src/data/tools.ts`; "from the Food tab" in `src/ui/hintWords.ts`.
- **Homeless:** `homeless` in `src/sim/economy.ts`, drawn by `hud.ts` (`noBed`).
- **Ruler stories:** `HOUSES` in `src/data/houses.ts`; `pickHouse` in `src/ui/housePicker.ts`; `.house .walls` in `housePicker.css`.
- **Weapons:** `slotOf` and `slotKeys` in `src/ui/handWords.ts`, used by `src/ui/generalHud.ts`.
- **A start that fails:** `src/ui/startFailed.ts` (new), called by `src/start.ts`.
- **Tests:** `test/hud-words.test.ts` (new).

## The owner's answers (2026-12-27: "A for all four")
1. The count of homeless people stands **in the people line at the top, in red, only when there are some**.
2. It counts **people there is no bed for**, in the houses or the main building.
3. A weapon that isn't shown leaves its number free: **each keeps its own** (the bow stays 4).
4. A ruler's story is **one sentence**.

## Notes
- Nothing here changes the rules or the saved state: no new `SIM_VERSION`. The homeless count is worked out from the state, in one pure function with a test.
- The glitch hunt needs a real browser. Look at every screen at 1280×800 and two other window sizes: title, house picker, town, each panel, each build tab, the general's view, pause menu, settings, help, town list. List each glitch here with its fix. With no browser, say so in the PR and leave the hunt to the PC.
- Don't restyle: the fonts, sliders and flag maker are done (21).
- `tools/text-fit.js` (21) finds text cut off or outside its box in a browser. 21 ran it at 1280×800 and found nothing, before 15's longer raise button. It doesn't look for panels that cover each other, and 21's notes list the screens it didn't open.

## Out of scope
Roads (17), placing what you can't afford and graying it (18).

## Done when
- Every screen looked at in three window sizes, the glitches found listed with their fix.
- Tests for the homeless count, and that weapons he doesn't own have no slot.
- `npm test`, typecheck and build, once at the end.
- 📷 The build bar, the people line with somebody homeless, the house picker, and the general's weapons with only the starting kit.
- 17's notes file written, with its questions.
- **Owner playtest:** do you still see any glitches?

## Result
**What you asked for**
- **Build bar:** the key has its own corner of the name, so a long name or a long key wraps beside it and can't run under it.
- The Animals tab is **Food**.
- **"3 homeless"** in red in the people line, only while there are some.
- **Rulers:** one sentence each; under it a dotted line and a small WALLS label.
- **Weapons he doesn't own have no slot.** What he owns but can't use where he is (the axe in the saddle) stays gray. The help line names only the keys he has ("1, 4 or Q weapons").

**Glitches found, each fixed**

| Where | What was wrong | Fix |
|---|---|---|
| House picker, 1204×660 | Back and Choose below the edge | shorter stories, less space in low windows |
| Flag maker, 1204×660 | the raven alone on a second row, "Found the town" below the edge | narrower symbol buttons, less space |
| Founding a town | if the game can't start (no 3D in the browser), "Founding your town…" stays for good | a page that says so, with a way back |
| Town, build bar | "It has to stand beside a road" lay on top of the other messages | it is the lowest slip of the same stack |
| Town, 1204 wide | the stores sheet lay over the raid warning and the raise button | it hangs right under the main building's line |
| Town, under 1100 wide | the clock dropped onto the army panel | the goods bar folds in two instead |
| Town, right side | an event's tag, and a warlord's, lay on the happiness, trade and building panels | the panels leave room for them |
| Town, general captive | his card lay on the same panels | the panels move up |
| Town, Walls tab | the wide bar touched the version in the corner | the bar stands 7 px higher |
| General on horseback | the long help line ran over his health bars | it folds in two, clear of them |
| Your towns | a very long name pushed the delete question out of its card | the name wraps |

**How it was looked at**
- **In a real browser** (the public site, so before the fixes): title, Settings and the house picker at 1280×800, 1204×660 and 1920×992; Controls, Help with two topics, Credits and the flag maker at 1204×660. That browser has no 3D, so no town opens in it.
- **Not in a real browser:** the town and the general's view, and every fix. The game's own page code filled 81 screens (each build tab, 31 panels of buildings and fields, happiness, army, the event tags and cards, the general on foot, mounted and captive, the end pages), and a layout program outside the browser drew them at 1280×800, 1204×660, 1920×1080 and 1100×700 and looked for text out of its box and panels on each other. It follows most of the page's rules but not all, so small distances can be off. It can't fold the goods bar in two (a big town with homeless people, windows about 1200 wide or less) and doesn't show the picker's two buttons: look at those first.
- **Flicker and things that stay stuck** show only in the running game. Only the founding page was found, from reading the code and seeing it.

**For the PC:** run `tools/text-fit.js` at the three sizes. It now also reports panels lying on each other; that part was written without a browser and has not been run.

**Checks:** typecheck and build pass. `npm test`: 753 of 754 pass. The one failure is `main`'s own, as in 15: `test/viewModel.test.ts` says `src/data/generalGear.ts` is out of date with its builder (that computer runs Node 22, not 24). No rule and no saved state changed.

📷 `16-shots/`: `build-bar`, `people-line-homeless`, `general-weapons`, `house-picker`. All four are drawn by that layout program, not by a browser.

## Seen, not changed
- A warlord's spoken note (`.lord-note`) shows for a moment on the right, where a panel may be open.
- The Food tab has the pastures and pens, but the farm, fields and bakery are still under Farming.
