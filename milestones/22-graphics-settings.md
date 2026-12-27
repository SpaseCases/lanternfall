# 22: more graphics settings

Row in `GAME_DESIGN.md`. Branch `m22-graphics-settings`, from `main` at bd5dc04. The row says Sonnet 5.6 medium; built in an Opus 5.6 session. PC only. Started 2026-12-27, beside Duet's milestone 17.

## The owner asked for
"add more graphics settings" (2026-12-24). Owner picked: shadows, grass and trees, light effects, each on its own beside Detail.

## Rules for this milestone
- **Nothing under `src/sim/` and nothing in the build tool changes** (owner, 2026-12-27): Duet is building 17 (roads) there at the same time. Road drawing and door turns are 17's too.
- The new settings are the player's, not the town's: they go in `settings.v1`, never in a save.
- Settings saved before this milestone must look the same as they do now.

## What each setting would hold (all from `QualityDef`)
| Setting | Fields | Low / Medium / High today |
|---|---|---|
| Shadows | `shadowMap` | 1024 / 2048 / 4096 px. There is no "off" yet |
| Grass and trees | `grass`, `flowers`, `ferns`, `floor`, `farTrees`, `wind`, `liteCrowns`, `treeNear`, `treeFine` | no grass, a third of the far trees / about half the grass / all |
| Light effects | `lights`, `air` | none / 6 lamps, contact shading, glow, mist / 12 lamps, also mirrored water and sun shafts |
| Detail only | `townProps`, `puffs`, `drops` | yard clutter, smoke, rain and snow |

`wind` moves flags and cloth as well as leaves. `treeNear` also decides which trees cast shadows, so Grass and trees changes how many tree shadows there are.

## Where things are
- `src/render/quality.ts`: `QualityDef`, `QUALITY`. New here: a pure function that mixes one def from Detail's level and the three picks.
- `src/core/settings.ts`: `Settings`, `defaultSettings`, `loadSettings` (a missing field gets its default).
- `src/main.ts`: `setQuality` (called by `pickQuality`, `runAuto` and once at start, written out), `changed` in `mountPauseMenu`, the dev hook's `setQuality` and `air`.
- `src/render/scene.ts`: `setQuality(name)` looks up `QUALITY[name]`: must take a mixed def instead. `quality_ === 'high'` in the draw picks the full-size air pass, and `QUALITY[quality_].air` is read there: both must come from the def. The `setQuality(quality_)` call after a land rebuild too.
- `src/render/city/forest.ts`, `ground.ts`, `townProps.ts`: `setQuality(q: QualityDef)` already take a def: no change expected.
- `src/render/autoQuality.ts`: `AutoQuality` knows only levels. `main.ts` calls `hold()` when the view changes; a changed setting must do the same.
- `src/ui/settingsPages.ts`: `choice`, `settingsPage`, `QUALITY_SAYS`. The title menu and the pause menu share this page.
- Tests: `test/quality.test.ts`, `test/autoQuality.test.ts`.

## Open questions (asked 2026-12-27; recommended first)
1. How do the three go with Detail and Auto? **Each starts on "Same as Detail"; one you set stays put while Auto moves the rest** / picking one turns Auto off / no "Same as Detail", three fixed picks.
2. Shadows: **Off, Low, Medium, High** / Low, Medium, High / On, Off.
3. Grass and trees: **one setting** / two, grass and flowers apart from trees.
4. Light effects: **one setting, Off to High** / two, night lamps apart from air and water effects.

## Answers (owner, 2026-12-27)
All four as recommended:
1. Each starts on "Same as Detail"; one the player sets stays put while Auto moves the rest.
2. Shadows: Off, Low, Medium, High.
3. Grass and trees: one setting. Low, Medium, High (no Off: the woods always stay).
4. Light effects: one setting. Off, Medium, High (no Low: Low Detail has none, so it would equal Off).

## Out of scope
Making anything faster (13b), new effects, new Detail levels, sound and other settings.

## Done when
- Each setting changes only its own fields (test over every mix), is remembered after a reload, and keeps its value while Auto steps (test).
- Settings from before this milestone give the same picture as before (test).
- One frame-time reading per setting: production build, Chrome at 4x CPU slowdown, 1280x800, pixel ratio 2.
- Settings page looked at once at 1280x800, no text cut off.
- `npm test`, typecheck and build, once at the end.
- **Owner playtest:** try each setting in a town, by day and by night.

## Result (2026-12-27)
Built. `mixQuality(detail, picks)` in `quality.ts` makes the def that everything draws from; `main.ts` `setQuality` and `pickParts` apply it. Pictures: `22-shots/settings.jpg`.
- **Checks:** `npm test`, typecheck and build pass. The new tests cover every mix of the settings, Auto stepping down past a set part, saving, and older or odd saved settings. In the browser: picked with the real buttons, kept after a reload, nothing cut off at 1280x800.
- **Frame time** (preview build, 4x CPU slowdown, 1280x800 at pixel ratio 2, the bot town of seed 1 on day 45, held still from above, 89 raiders; each frame drawn 6 times, so steps of about 1.2 ms are all it can tell apart):

| Setting (rest Medium) | ms a draw | Draw calls | Triangles |
|---|---|---|---|
| All Medium, first and last reading | 8.7, 7.6 | 400 | 3.76M |
| Shadows off | 5.4 | 222 | 2.23M |
| Shadows high | 8.7 | 400 | 3.76M |
| Grass and trees low | 7.6 | 393 | 3.04M |
| Grass and trees high | 7.6 | 400 | 4.14M |
| Night, all Medium, first and last | 8.7, 7.6 | 403 | 3.77M |
| Light effects off (night) | 7.6 | 396 | 3.77M |
| Light effects high (night) | 8.7 | 403 | 3.77M |

- **Only Shadows off clearly helps here** (about a third). The others are within the noise on this PC; a weaker graphics chip may show more.
- Changing a setting is one frame of 20 to 360 ms at 4x, as changing Detail already was.
- The woods and grass are now laid out again only when their own part changed, so changing shadows or lights doesn't pay for it.
- **Also changed:** `storage.ts` reaches localStorage through `globalThis`, so a Node test can load the settings.
- **Not checked:** a real Neo or Mac; the general's view with each setting; the smooth look (Pixel look off) with light effects on High, which is what turns its full-size air pass on.
- **Owner playtest, still to do:** try each setting in a town, by day and by night, and say if any picture or wording is wrong.
