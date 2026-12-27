# 27: The opening

Row in `GAME_DESIGN.md`. Branch `m27-opening`, on the PC, beside 24 on Duet (`GAME_DESIGN.md`, "Two at a time"). Opus 5.6, medium effort. Findings behind it: `milestones/23-three-reviewers.md`, entries F3, F7 and A7.

## The owner asked for
"For your first town it shows a cutscene of a town burning in the great siege and the general sneaking out with refugees to found the new one" (2026-12-27). In cut paper. And a few pictures of it before it is all built.

## Scope
1. **The cutscene:** about 30 seconds, six pictures in cut paper with parts that move, a line of words under each. Shown before the first town, and again from the title screen whenever you like. Any key or click skips it.
2. **The first look (A7):** a new town opens close to the camp and pulls slowly back; the first touch of the camera stops the pull-back. The first morning is drawn brighter. Drawing only.

## The story, six pictures of about 5 seconds
| | Picture | Moves | Words (draft) |
|---|---|---|---|
| 1 | The old city at night, its walls ringed by torches, roofs on fire | fire flickers, sparks and smoke rise, a burning stone flies over | "In the winter of the Great Siege, the old city burned." |
| 2 | The gate is down; raiders in the breach against the flames | they push in, a banner falls | "The walls were breached before dawn." |
| 3 | Outside, by a small door in the wall: the general with a lantern, hooded, waves people out | they come out one by one | "One general found a way out, and did not go alone." |
| 4 | The line of refugees along a hill, the city a red glow far behind | they walk, the hills slide past | "They walked by night, and hid by day." |
| 5 | A snowed-in mountain pass, grey light, the line very small | snow, they climb | "Over the mountains, where no road goes." |
| 6 | The empty valley under the moon: he plants your flag | the flag goes up, lanterns are lit | "And here, they began again." |

Picture 6 is the same valley the founding animation starts from (`titleScene(false)`), so the town goes up out of the last picture, and the game opens at dawn.

## Open questions (answered 2026-12-27: A to all four)
1. **The look:** are the pictures right? A: yes, build it. B: changes, in the owner's words.
2. **When does it play?** A: after you choose your house and crest, so the refugees carry your flag. B: as soon as you press "Found a town".
3. **Words under the pictures?** A: one short line each. B: none, only pictures and sound.
4. **The brighter light:** A: only the first morning, back to the real hour by 11:00. B: every dawn is brighter.

## Where things are
- **The paper:** `src/ui/paperFaces.ts`: `cut`, `bit`, `PAPER` (the paper filter). `src/ui/titleScene.ts`: `titleScene`, `house`, `lantern`, `stakes`.
- **The style to match:** `src/ui/foundingScene.ts` and `.css`: pieces as `<img>` in a 1600 by 900 stage, moved by CSS `transform` and `opacity`.
- **Order of screens:** `src/start.ts` `ask()`; `src/ui/title.ts` `showTitle` (the title's list); `src/ui/housePicker.ts` `pickHouse` (its `crest()` page shows the founding scene, then `done`); `src/ui/townList.ts` opens saved towns.
- **Seen once:** `src/core/storage.ts` `readStored`, `writeStored`.
- **Sound:** `src/audio/index.ts` `sound`; `src/audio/mixer.ts` `music`, `setBeds`, `play`. Beds that fit: `fire`, `melee`, `gale`, `wind`, `crickets`; shots: `collapse`, `catapult`, `boulder`, `hornRaid`, `bell`.
- **First look:** `src/game/camera.ts` `OverheadCamera` (`setPose`, `update`); `src/main.ts`: `opened` is null for a new town, `world.setClock(viewHour ?? …)` in the frame; `src/render/scene.ts` `setClock`, `daylightAt`. `START_HOUR` is 6.

## Notes
- Nothing under `src/sim/` changes: the state hash stays as it is, and 24 owns `SIM_VERSION` this time.
- Shared with 24: a few lines of `src/main.ts` (it changes the key handler and `setSpeed`) and `camera.ts` (`focus`). Keep the edits small and away from those.
- "First town": no saved towns and the cutscene not seen in this browser. Where storage is blocked it would come every time, so there it plays only from the title screen.
- Never let it stand in the way: if a picture fails to load, go on to the town.
- `prefers-reduced-motion`: the same pictures, only fading.
- The paper filter is slow to paint. Draw the next picture while the one before it is showing.

## Out of scope
A playable siege at the start, the ending's pages (35, which reuses this style), new recordings or downloads, any rule of the game.

## Done when
- 📷 A few frames shown to the owner before the rest is built.
- Tests: when it plays by itself and when not; the first morning's hour goes back to the real one without a jump.
- Skipped by a key and by a click at any moment; doesn't play again by itself; the title's entry plays it again.
- Runs smoothly at 4× CPU slowdown on the production build.
- `npm test`, typecheck and build once at the end, the state-hash, save and purity tests among them.
- `milestones/30-compass.md` written, with its questions.
- **Owner playtest:** found a first town with the sound on. Does the story read, and is anything too loud or too long?

## Result (2026-12-27)
- **Built:** six moving paper pictures, 30.1 seconds, with music, fire, wind and single sounds; "Watch the opening" on the title screen; the first view pulls back from 24 m to 40 m in 12 seconds; the first morning is lit from 09:00 on and meets the clock at 11:00.
- **Files:** `src/ui/opening.ts` (`playOpening`), `opening.css`, `openingArt.ts` (`PICTURES`), `openingPlan.ts` (`opensWithStory`, `lightHour`); small edits in `start.ts`, `title.ts`, `housePicker.ts`, `audio/index.ts` (`story`, `cue`), `camera.ts` (`pullBack`), `main.ts`. Nothing under `src/sim/`.
- **Checked on the production build** (`tools/opening-check.ts`): a key and a click each end it at once; it doesn't come twice; the title plays it again; no errors. `npm test`, typecheck and build pass; the test files are unchanged but for the new `test/opening.test.ts`.
- **Smoothness at 4x CPU slowdown, 1280 by 800, pixel ratio 2:** median 6.5 ms, 95% under 6.6 ms. The page's script pauses once as each picture is prepared (423 ms for the first two, 183 ms, then 60 to 80 ms); the movement is the browser's own and doesn't wait for the script.
- **Not checked:** the sound (nobody has heard it), Safari and a real Mac, "reduce motion" by eye.
- **Assumed:** 30 seconds as six times five; the general in a red hood; the wording of the six lines.
- **For 35:** the ending's pages can reuse `openingArt.ts` (people, fire, walls) and `playOpening`'s way of showing pictures.
- **When merging after 24:** both touch `src/main.ts` and maybe `camera.ts`. The one merged second merges `main` in and runs `npm test` again.
