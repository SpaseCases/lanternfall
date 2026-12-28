# 35: The town's story

Row in `GAME_DESIGN.md`. Branch `m35-town-story`. Opus 5.6, medium effort. PC only (the look), after 27 and 34. From the reviewers' F7 (`milestones/23-three-reviewers.md`).

## Scope
1. **The facts, counted and saved** (`src/sim/`): what the story needs and the state doesn't keep yet: the worst night, what became of each warlord, what the general did.
2. **A few cut-paper pages** after the Great Siege, won or lost, in the opening's style: the crest, the worst night, the warlords, the general.
3. **One picture to save** and show a friend.
4. A town with little to tell still reads well.

## Open questions (ask these first, recommended answer first)
1. **How long is it?** A: four or five pages you click through, each with one picture and two or three lines. B: it plays by itself like the opening, about 30 seconds, and can be skipped. C: one large page.
2. **When does it come?** A: a button on the end screen ("Read the town's story"), won or lost. B: by itself before the end screen.
3. **What is on the picture you save?** A: the crest, the town's name, its days and winters, its worst night and the warlords it beat, on one paper sheet. B: a view of the town itself with a paper caption under it.
4. **How are the pages worded?** A: like a chronicle, plain and a little dry ("In the second winter the Hammer broke the east gate"). B: in your ruler's own voice, a different one for each house.

Show a sample page before drawing the rest.

## Where things are
- **The end screen:** `src/ui/hud.ts` (`s.outcome === 'won'` and `'lost'`, `over`, `overTitle`, `overText`), words in `wonText` (`src/ui/siegeWords.ts`). After a win the town can play on (`playOn` in `sim.ts`).
- **What is counted already:** `SimState.stats` in `src/sim/types.ts` (raiders killed, raids survived, buildings lost, rebuilt, burnt, buried, trade, town events).
- **The warlords:** `s.warlords` (`beaten`, `at`, `since`), `src/sim/chiefs.ts`: `seize`, `ransomLord`, `freeLord`, `stepHeld` (escapes). Nothing counts how often each was taken, ransomed or got away.
- **Paper to start from:** `openingArt.ts` (`PICTURES`, `layerSvg`), `opening.ts` (`playOpening`), `paperFaces.ts` (`faceSvg`), `dungeonArt.ts` (`gateSvg`, `cellSvg`), `paper.ts` (`sheet`, `slip`), the crest: `crestPixels.ts`. `scene` in `dungeonCard.ts` draws an SVG once onto a canvas: the saved picture can go the same way.

## Notes
- A new count in the state bumps the version; no migration is needed before 1.0.

## Out of scope
A report after each raid (the owner passed on that, 2026-12-21), sharing online.

## Done when
- Tests: the facts are counted right and saved; a town with little to tell still reads well; the state hash, save and purity tests.
- Pictures of a won and a lost town's pages.
- **Owner playtest:** finish a game and read it.
