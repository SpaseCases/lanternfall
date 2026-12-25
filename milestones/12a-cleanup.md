# Milestone 12a: Clean-up and smaller files (🖥 PC only)

Notes written on the PC, 2026-12-21. Goal and done-when: `GAME_DESIGN.md` row 12a. Just before 13, with no other session or branch open.

Owner, 2026-12-21: "Add a milestone for GitHub pruning and cleaning, along with file size minimizing".

## Where things stand (measured 2026-12-21)
- **GitHub:** 100.7 MB of files in the repo, about 80 MB of packed history. **50 MB is milestone screenshots** (`7e-shots` 20 MB, `7g-shots` 16 to 19 MB). Next are the character files (25 MB) and the bake sources in `reference/` (15 MB).
- **The game:** the code is about 0.4 MB to download. The character files are 25 MB on disk and about 13 MB zipped if every one loads. GitHub Pages already zips them, so zipping again saves nothing. Animals load only when asked for, so the real first load is less and hasn't been measured.

## Part A: the repo
- List every merged branch, stale worktree, stash and leftover file; show the list, then remove what the owner okays.
- Milestone pictures: keep the final ones a document links to, as small JPG or WebP. Delete older tries.
- Dead code and tools: old bakers, `kaykit`, the code-built horse, unused exports and packages. Each goes only when nothing imports it and no document needs it.
- Long documents: move finished milestones' detail out of `GAME_DESIGN.md` and `CLAUDE.md` into their notes.
- **Never delete:** `reference/` files a baker reads, `milestones/7b-baseline`, `milestones/5-economy`, anything waiting for the owner's approval, licence rows and `CREDITS.md`.

## Part B: the download
- Measure the first load: what is fetched before you can play, in MB and seconds on slow school wifi.
- Character movement files: drop frames that can be worked out from their neighbours, share repeated movements, store smaller numbers.
- Load later what isn't needed at the start: raiders until the first raid, soldiers until a barracks, animals until they're near.
- Check that Firebase (14) also zips `.bin` files. If it doesn't, ship them zipped and unzip in the browser.

## Checks
- Every test, typecheck, build and look check gives the same result before and after. Every bake tool still runs.
- `army-motion check`, `villager-check` and `tack-check` still pass after any change to movement files, and pictures look the same.
- A table in these notes: repo files, history, full download and first load, before and after. **Targets:** repo files under 55 MB, first load under 8 MB.
- A test that fails when the built game grows past the new size.
- Owner playtest: open the public site on a school computer and time it.

## Questions (each has a recommended answer; silence keeps it)
1. **Rewrite the history to shrink GitHub's 80 MB?** Recommended: no. Deleting files doesn't shrink it; only a rewrite does, and that breaks every other copy and changes every commit number, including `9f58000`, where the sword animations are kept.
2. **How many old pictures do you want to keep?** Recommended: only the final ones per milestone.
3. **Should GitHub delete a branch by itself once its PR is merged?** Recommended: yes, one setting, so branches don't pile up again.

## The owner's answers (2026-12-24)
1. Keep the windmill fix, get rid of anything not needed.
2. Rewrite the history if it doesn't affect the game (it doesn't): **do it last**, full backup first, ask again before the force push.
3. Pictures: only the final ones a document links to.
4. GitHub deletes merged branches: turned on.

## Progress (branch `m12a-cleanup`, from main 5081f2b)
- Done: `fix-great-windmill-sails` merged (6470805; typecheck, `farmstead` and `townLife` tests pass; sails not yet looked at in a browser).
- Measured: repo files 311.7 MB (pictures 198, character files 75, sound 16, reference 15). History on disk by kind: pictures 201.6, characters 49.2, sound 16.2, reference 5.6, code and docs 4.5 MB. `dist` 72 MB.
- Owner, 2026-12-24: "Do everything besides the rewrite, too much work." **No history rewrite.**
- Done: all branches but `main`, this one and `origin/fix-great-windmill-sails` deleted (backup of every ref: `../lanternfall-before-12a.bundle`); extra worktrees and the old stash removed (four m11 folders and `m9q-work-clothes` are left as plain folders, held open by idle sessions; delete when they close); screenshots not named in a document deleted, the rest JPG (198 -> 17 MB); KayKit baker, ten unused tools, four unused exports removed.
- Done: `public/units` stored packed (`src/data/unitPack.ts`, `tools/unitFile.ts`), 75.2 -> 24.5 MB, positions within 0.05 mm, frames exact. All tests pass, every bake tool runs and a second bake changes nothing, `army-motion check` output identical to main's, `villager-check` passes.
- Done: raiders and soldiers load behind the game (`AFTER` in `unitView.ts`); size test `test/size.test.ts`. Long documents left as they are (no size gain).
- Pushed to `main` and deployed (2026-12-24, 66b7e64); the old windmill branch and all extra worktrees are gone. Done.

## Result (2026-12-24)
| | Before | After |
|---|---|---|
| Repo files | 311.7 MB | about 80 MB (target 55 not reachable: music 16, bake sources 15, characters 24.5) |
| History | about 277 MB | unchanged (no rewrite, owner) |
| Built game | 72 MB | 43 MB |
| Character files | 75.2 MB | 24.5 MB |
| Before you can play | all character files at once | 7.2 MB, sound aside (10.6 with the music and sounds, which don't block) |

Not checked: the windmill sails in a browser, a raid in a browser, load time on a school computer (owner playtest).

## Where things are
- `public/units/`: `frames-*.bin` (29 MB, all used) and character `.bin` files (46 MB); writers in `tools/bake-*.ts`, `tools/bake/crowdFile.ts`; loader `src/render/crowd.ts`.
