# 21: the look of the menus

Row in `GAME_DESIGN.md`. Branch `m21-menu-look`, from `main` at fe686ef. Opus 5.6, medium effort. PC only. Started 2026-12-27, beside Duet's milestone 15.

## The owner asked for
- "maybe choose a new font that fits the theme better" (three samples first; today's font stays an option)
- "make the flat maker pixilated (finely) to match the game style or paper" (the flag maker; a picture of each first)
- "make the sliders in the settings fit the theme more"
- "add a loading animation when making a town"

## Rules for this milestone
- **Nothing under `src/sim/` changes** (owner, 2026-12-27): Duet is building 15 there at the same time. Also stay out of 15's other files where possible: `nightLights.ts`, `hud.ts`, `buildingPanel.ts`, `hintWords.ts`, `helpWords.ts`.
- **Pictures first.** The owner picks before any of it is built.
- Fonts are bundled, never fetched from another host (the school network). A font file is a download: the owner's OK first, then a row in `CREDITS.md`.

## Where things are
- `src/style.css`: `--serif` in `:root` is the font of the whole page; `.set input[type='range']` is the sliders' only style. `src/ui/parleyCard.css` line 5 names the same fonts again: make it use `--serif`.
- **Today's font is whichever the computer has:** Iowan Old Style on a Mac, Palatino Linotype on Windows. So the two look different, and widths checked here don't hold on the Neo. A bundled font fixes that.
- `src/ui/settingsPages.ts`: `slider` (camera speed, music, effects, nature).
- `src/ui/housePicker.ts`: `pickHouse`, in it `crest` (the flag maker) and the "Founding your town…" screen, which stands still. `housePicker.css`: `.maker`, `.choices`, `.wait`.
- `src/ui/crestPicture.ts`: `shieldPicture`, `flagPicture`, for the menus only. They draw with `drawCrest` (`src/render/crestArt.ts`), which the town's flags and shields use too: leave that one as it is.
- `src/start.ts`: shows the screens, imports `main.ts`, then takes `.newtown` and `.scene` away. A saved town goes through here too.
- `src/main.ts` builds the land and models at its top level in one go, so the page can't draw meanwhile. Only animations the browser runs by itself keep moving: CSS `transform` and `opacity`. No JavaScript, canvas or SVG-attribute animation.
- `src/ui/paper.ts`: `dressPage` and the `--paper-…` pictures. `src/ui/titleScene.ts`: `sceneUrl`, the cut-paper scene behind the menus.

## Answers (owner, 2026-12-27, from pictures)
1. Font: Grenze Gotisch for titles, Grenze for the rest.
2. Flag maker: fine pixels.
3. Slider: a lantern on an inked line.
4. Loading: a paper town goes up, piece by piece.

## Out of scope
Overlapping text and other UI fixes (16), new graphics settings (22), the crest as it flies in the town.

## Done when
- The owner picked from pictures before anything was built.
- No text cut off at 1280×800: title, new town, flag maker, settings, controls, help, the town's HUD and its panels.
- The animation keeps moving while the land is made (measured, on the production build at 4× CPU slowdown).
- `npm test`, typecheck and build, once at the end.
- **Owner playtest:** found a town.

## Result
Built 2026-12-27. Nothing under `src/sim/` changed. Not merged, pushed or deployed.
- **Fonts:** three bundled files, 121 KB, drawn 10% larger (`size-adjust`) because Grenze is narrow and small.
- **Crests:** `crestPixels.ts`, for every menu that shows one. One pixel is 3 CSS px in the large pictures, about 1.5 in the choices, 1 in the HUD.
- **Loading:** `foundingScene.ts`. On the production build the page is held up about 5 s on this PC and 27 s at 4× CPU slowdown; the scene kept drawing the whole time (longest gap 77 ms at full speed). A saved town opens with the same scene.
- **Text:** `tools/text-fit.js` found nothing cut off at 1280×800 on 16 menu pages, the build tabs and 29 building panels. It does not look for panels that cover each other (16), and did not open the parley card, town events, the engine, gate and happiness panels, the end screens or the general's view.
- `npm test`, typecheck and build pass. No request goes to another host.
- **Not checked:** Safari and Firefox (the slider has its own rules for Firefox), a real Mac.
- **Owner playtest (to come):** found a town. Is the small text easy to read? Does the lantern slide well? Does the town going up feel right for the wait?
