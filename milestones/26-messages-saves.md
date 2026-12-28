# 26: Messages and safer saves

Row in `GAME_DESIGN.md`. Branch `m26-messages-saves`. Sonnet 5.6, medium effort. Either Duet or the PC, **alone**: it may touch every place in `src/sim/` that sends a message. Findings behind it: `milestones/23-three-reviewers.md`, entries Q3 and A6.

## The owner asked for
Picked from the reviewers' lists on 2026-12-27: Q3 (a raid sends about 24 messages in 15 seconds, four show at a time, and there is no list to go back to) and A6 (one town open in two tabs: the older tab wrote day 1 over day 4, and a town can't be copied out of the browser).

## Scope
1. **A list of messages (Q3).** A small button by the clock opens the last 30 messages, newest first, each with its day and hour. The same message again becomes one line with a count ("Longhouse: the stores are full ×4").
2. **A click goes to the place (Q3).** Messages about a building, a fight or a region know where it was; the camera glides there. The others are plain text.
3. **An older tab never writes over a newer save (A6).** Before it saves, a tab checks whether the kept town is newer than the one it last wrote or opened. If so it writes nothing and asks.
4. **A town as a file (A6).** Save a town to a file and open one, so a town can be kept safe or given to a classmate. A damaged file, one that is no town, and one from too old or too new a version are refused in plain words, and nothing kept is lost.
5. **The browser is asked to keep the data** (`navigator.storage.persist`), once, at the first save. A no changes nothing and isn't shown as an error.

## Open questions (ask first, recommended answer first)
1. **A tab notices that this town was played further in another tab. What may you do?** A: open the newer one, or keep the older one as a town of its own in an empty place; nothing is ever written over. B: the same, and also "Write over the newer one".
2. **You open a town from a file and all five places are full. What then?** A: it asks which town to replace, and asks once more before it does. B: it says there is no room, and you delete one yourself first.
3. **Where do you save a town to a file?** A: on the page with your towns and in the pause menu. B: only on the page with your towns.
4. **Do repeated messages also merge where they pop up on the screen?** A: yes, the one on the screen counts up ("×4") instead of filling all four places, which leaves room for others in a raid. B: no, only in the list.

**Answered 2026-12-27:** 1A, 2A, 3A, 4A (all recommended). Built beside 28 on Duet, not alone; 28 merges first, and 28's notes are not written here.

## Where things are
Read with `tools/outline.ts`.
- **Sending a message:** `emit(s, type, msg)` in `src/sim/state.ts`: adds `{seq, tick, type, msg}` to `s.events`, which keeps the newest `EVENT_KEEP` (30, same file). `SimEvent` and `EventType` in `src/sim/types.ts`. Called about 130 times in some 34 files: `grep -rn "emit(s" src/sim`. The most are in `army.ts` (21), `economy.ts` and `build.ts` (9 each) and `raids.ts` (8).
- **Showing it:** `update` and `say` in `mountHud` (`src/ui/hud.ts`): events newer than `seenSeq` become slips in `toasts`, four at most, 5 seconds each (winter's 12). The clock's panel is `div('panel clock', right)`. The words on it: `src/ui/warnWords.ts`.
- **Who else reads `s.events`:** `SlowDown` in `warnWords.ts`, the sounds (`src/audio/`), and tests that look for a message. Merging must not hide an event from them: merge when showing, not in the state.
- **Going to a place:** `camera.glide({ tx, tz, dist })`. 25's stuck list does just this: `mountStuckList` in `src/ui/stuckList.ts` and its call in `src/main.ts`. It is also the pattern for a list that opens and closes, in the left column.
- **Saving:** `createAutosave` in `src/game/autosave.ts` (founding, each season, won or lost, page hidden), called from `src/main.ts` with `writeTown`. `src/core/saveStore.ts` is the IndexedDB part: cards and towns in one transaction (`run`). `src/game/saves.ts` is pure: `TownCard` (its `saved` is the time in ms), `cardOf`, `packTown`, `openTown`, `refusal`.
- **The towns' page:** `pickTown` in `src/ui/townList.ts` (Continue, Rename, Delete with a second question). The pause menu: `mountPauseMenu` in `src/ui/pauseMenu.ts`; its `save` comes from `main.ts`. How a town is chosen before the game starts: `src/start.ts`.
- **Tests:** `test/saves.test.ts`, `test/hud-words.test.ts`, `test/warnings.test.ts`, `test/help-words.test.ts` (tooltips and help words).

## Notes
- **The place of a message:** an optional last argument of `emit`, `{ x, y }` in tiles, kept in the event. Give it to those that have an obvious one (built, burnt, destroyed, raid spotted, region lost, villager killed, squad messages); leave the rest. Keep the building's place, not its id: it may be gone when you click.
- That changes the state's shape: `SIM_VERSION` is 52 after 25, so take 53, with a one-line step in `migrate.ts` so that saves from 45 on still open.
- **The newer tab:** compare inside the write's own transaction (read the kept card, then write or refuse), or two tabs can still pass each other. Compare with the `saved` time this tab last wrote or opened, not with the town's day: someone may have gone back on purpose. A town deleted in another tab must not come back by itself either.
- A tab that is being hidden or closed can't ask: it writes nothing, and asks when it is looked at again.
- **Size:** a grown bot town (day 14, 52 buildings) is 1.0 MB as text and 0.1 MB packed with `CompressionStream('gzip')`, which every browser the game runs in has.
- **The file:** school computers and mail often refuse unknown file types. Try a plain name such as `Lanternhold.json`, or a packed file, on the owner's school network before settling. Say in the notes which was chosen and why.
- **A file from someone else is not to be trusted.** Read it as data only, limit its size before unpacking, check that it is a town before it is kept, and put names on the page as text (`textContent`), never as HTML. `migrate` checks the version, not every field.
- A town opened from a file must give the same state hash as the one saved, the paths in the ground included.
- 25 keeps the list of stuck workplaces apart from this one: that says how things stand now, this says what happened. Don't join them.

## Out of scope
Accounts, saving to a server, sharing by link, sorting or searching messages, a report after each raid (the owner passed on that, 2026-12-21).

## Done when
- Tests: repeats merge and are counted, the list holds 30 at most, an older tab is refused and writes nothing, a town written to a file opens to the same state hash, a damaged, foreign, too old or too new file is refused in plain words and leaves the kept towns alone.
- `npm test`, typecheck and build, once at the end; same-seed, save and purity tests among them.
- 📷 The open list after a raid, the question an older tab asks, the towns' page with a file saved and opened, a refused file.
- Tried in a real browser with two tabs of the same town.
- 28's notes file written (`milestones/28-land-worth-holding.md`), with its questions.
- **Owner playtest:** send a town to a classmate.

## Result (built 2026-12-27, branch `m26-messages-saves`)
**Built:** all five scope items. `emit` takes an optional place (kept as a tile); the News button by the clock; repeats count up in the list and on the slips; guarded writes and the question; town files from the towns' page and the pause menu (and from the title when there are no towns); `persist` asked once. `SIM_VERSION` 54 (53 is 28's; saves from 45 on open).

**Chosen:**
- The file is plain `<town>.json`, unpacked (about 1 MB): readable, and no packed format to refuse. Not tried on the school network.
- Refused clicks ("Not enough wood") stay out of the list; the list and its button are hidden in the general's view.
- A message merges only with the exact same words.
- A hidden tab saves only if its town changed, so switching between two tabs doesn't raise the question by itself.
- A rename in another tab is kept by the game's next save.

**Checked:** `npm test`, typecheck, build. Headless Chrome: a raid and the list, a click gliding there, a foreign file refused, a file opened and saved, two tabs (the question, save to file, keep as own town, open the newer one).

**Not checked:** a real download and file picker by hand, Firefox or Safari, a tab closed rather than hidden, the all-five-places-full screen.

**28 merged in** (2026-12-27, by Duet): 28's three messages about lost land have their place, the region's hold. `SIM_VERSION` 54. A town kept by version 52 and one kept by 53 were opened, written to a file, read back with the same state hash, and played on for three days. In headless Chromium the loss of a region is in the News list and a click goes there (`26-shots/`). The whole test run, types and build pass, except `viewModel` ("generalGear.ts is what its builder makes"), which fails on `main` on Duet's machine too.

**Owner playtest:** send a town to a classmate on the school network; report if the file is blocked or won't open.
