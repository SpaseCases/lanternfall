# 16: UI fixes

Row in `GAME_DESIGN.md`. Branch `m16-ui-fixes`. Sonnet 5.6, medium effort. Either Duet or the PC. Planned 2026-12-27 while building 15; no code yet.

## The owner asked for
- "There are some ui glitches as well": text overlaps or is cut off, panels cover each other, things flicker or stay stuck. Which screens: not said, 16 finds them.
- "fix the hot keys as they often overlap with the name of the building" (the build bar)
- "rename the animals tab to food"
- "an indicator of how many people are unhoused"
- "make the ruler descriptions shorter and differentiate the walls note"
- "make it so the weapons you don't have aren't grayed out but instead aren't there at all"

## Where things are
Read with `tools/outline.ts`; line numbers are from 2026-12-27.
- **Build bar:** `src/ui/hud.ts`, `mountHud` (`rows`, `writeKeys`). `src/style.css`, `.build-tools .key` is laid over the button's top right corner and `.name` leaves it only 12 px, so a name that fills its button, or a longer key label (`keyLabel` in `src/game/binds.ts`), runs under it. Read from the code, not seen on screen.
- **Tab names:** `TABS` in `src/data/tools.ts`. "from the Animals tab" is also written in `src/ui/hintWords.ts` (`food` hint).
- **People line:** `hud.ts`, `people.n` and `people.of` ("12/14 · 3 free").
- **Homes:** `housingCap` and `villagerCount` in `src/sim/economy.ts`. A villager with no house lives in the main building (`home` is its id or -1, `homesOf` in `src/sim/happiness.ts`), which has beds for `START.villagers`. More people than beds happens after a house is lost, or with refugees (`onFloor` in `src/sim/townEvents.ts`).
- **Ruler stories:** `HOUSES` in `src/data/houses.ts` (`story`, `walls`); drawn in `pickHouse`, `src/ui/housePicker.ts`; `.house .story` and `.house .walls` in `housePicker.css`.
- **Weapons:** `src/ui/generalHud.ts`: the slots are made once from `WEAPON_ORDER`, and `set('owned', …)` grays what `canHold` refuses. That is two things: not his (hide it), and his but not usable here, like the axe on horseback (still gray). The number keys: `src/game/firstPerson.ts`, `Digit`.
- **Look here first for glitches:** the main building's line (`.seat`). Since 15 its button also gives the people needed ("Raise to keep: … wood, … stone, … gold, 30 people"), and nobody has seen it at 1280 wide.

## Open questions (ask at the start, multiple choice; the first answer is the recommended one)
1. **Where does the count of people without a home show?** In the people line at the top, in red, only when there are some · as its own mark in the top bar, always · only in the Stores sheet.
2. **Who counts as without a home?** People there is no bed for, in the houses or the main building · everyone who doesn't live in a house, also those in the main building.
3. **When a weapon isn't shown, what happens to the number keys?** Each weapon keeps its own number (the bow stays 4) · the ones you own close up, 1, 2, 3.
4. **How short should a ruler's story be?** One sentence · no story, just the name, bonus and walls.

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
(filled in at the end)
