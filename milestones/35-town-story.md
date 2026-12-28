# 35: The town's story

Row in `GAME_DESIGN.md`. Branch `m35-town-story`. Opus 5.6, medium effort. PC only (the look), after 27 and 34. From the reviewers' F7 (`milestones/23-three-reviewers.md`).

## Built 2026-12-27 (owner's playtest left)
**The owner's answers:** pages you click (1A), a button on the end screen (2A), the paper sheet (3A), like a chronicle (4A).
- **Five pages:** the crest and the town, the worst night (or day), the warlords' portraits with what became of each, the general, the end (the siege beaten, or the road again). Back, Next, the arrow keys, Escape. Each picture is made from what happened in that town.
- **"Save as a picture"** on the last page: a 1200x1560 PNG with the crest, name, age, worst night and warlords.
- **Counted in the sim** (`src/sim/story.ts`), save version 58. A town from before starts its story when it is opened.
- **Checked:** `npm test`, typecheck, build; `tools/story-check.ts` at 1280x800 and 1366x657; 120 mixes of facts read for broken or too long text. Pictures: `35-shots/`.
- **Not checked:** a game really played to its end (the checks set the facts by hand); the pages at 4x CPU slowdown; Safari and Firefox; phones.

## Scope
1. **The facts, counted and saved** (`src/sim/`): what the story needs and the state doesn't keep yet: the worst night, what became of each warlord, what the general did.
2. **A few cut-paper pages** after the Great Siege, won or lost, in the opening's style: the crest, the worst night, the warlords, the general.
3. **One picture to save** and show a friend.
4. A town with little to tell still reads well.

## Open questions (answered above)
1. **How long is it?** A: four or five pages you click through, each with one picture and two or three lines. B: it plays by itself like the opening, about 30 seconds, and can be skipped. C: one large page.
2. **When does it come?** A: a button on the end screen ("Read the town's story"), won or lost. B: by itself before the end screen.
3. **What is on the picture you save?** A: the crest, the town's name, its days and winters, its worst night and the warlords it beat, on one paper sheet. B: a view of the town itself with a paper caption under it.
4. **How are the pages worded?** A: like a chronicle, plain and a little dry ("In the second winter the Hammer broke the east gate"). B: in your ruler's own voice, a different one for each house.

Show a sample page before drawing the rest.

## Where things are
- **35:** counting: `stepStory`, `arrive`, `toll`, `tollBuilding` in `src/sim/story.ts`, called from `sim.ts`, `combat.ts`, `fire.ts`, `plunder.ts`, `chiefs.ts`. Words: `storyWords.ts`. Pictures: `storyArt.ts` (`nightPicture`, `crestPicture`, `lordsPicture`, `generalPicture`, `endPicture`). The book and the sheet: `storyBook.ts`. The button: `tale` in `hud.ts`.
- **The end screen:** `src/ui/hud.ts` (`s.outcome === 'won'` and `'lost'`, `over`, `overTitle`, `overText`), words in `wonText` (`src/ui/siegeWords.ts`). After a win the town can play on (`playOn` in `sim.ts`).
- **What is counted already:** `SimState.stats` in `src/sim/types.ts` (raiders killed, raids survived, buildings lost, rebuilt, burnt, buried, trade, town events).
- **The warlords:** `s.warlords` (`beaten`, `at`, `since`), `src/sim/chiefs.ts`: `seize`, `ransomLord`, `freeLord`, `stepHeld` (escapes). Nothing counts how often each was taken, ransomed or got away.
- **Paper to start from:** `openingArt.ts` (`PICTURES`, `layerSvg`), `opening.ts` (`playOpening`), `paperFaces.ts` (`faceSvg`), `dungeonArt.ts` (`gateSvg`, `cellSvg`), `paper.ts` (`sheet`, `slip`), the crest: `crestPixels.ts`. `scene` in `dungeonCard.ts` draws an SVG once onto a canvas: the saved picture can go the same way.

## Notes
- **To fix (owner, 2026-12-28):** on the general's page the sword has no handle. `HELD.sword` in `storyArt.ts` needs a grip and a pommel below the crossguard, with the hand on the grip. Look at the other five weapons in `HELD` at the same time (only the sword and the axe have been drawn on a sheet), then `tools/story-shots.ts`. **Done in 12a (2026-12-27).**
- A new count in the state bumps the version; no migration is needed before 1.0.

## Out of scope
A report after each raid (the owner passed on that, 2026-12-21), sharing online.

## Done when
- Tests: the facts are counted right and saved; a town with little to tell still reads well; the state hash, save and purity tests.
- Pictures of a won and a lost town's pages.
- **Owner playtest:** finish a game and read it.
