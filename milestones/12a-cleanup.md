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
- Check that Firebase (13) also zips `.bin` files. If it doesn't, ship them zipped and unzip in the browser.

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
