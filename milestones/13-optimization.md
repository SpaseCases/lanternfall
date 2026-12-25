# 13: optimization pass

Branch `m13-optimization` (not pushed). **Status: nearly done; see "What's left".**

## The owner's answers (2026-12-24)
- What may look simpler: "Far things first, then ask me again on whatever it takes". Nothing has been made simpler so far. Ask before cutting anything nearer, or effects, shadows or grass.
- Auto graphics: yes, and the default. It drops a level if slow and goes back up when there's room; picking a level by hand turns it off.
- No MacBook Neo yet: measured on this PC with the CPU slowed 4x. The graphics chip's part stays an estimate.
- Merge: ask at the end, with before and after numbers. Nothing is pushed until then.

## Where things are
- `src/sim/field.ts`: `holdsTo`, `carryOver` (villager paths kept as far as a change of ground didn't touch them), `leftBy`, `walkBase`, `atLeastFor`.
- `src/sim/economy.ts` `assignJobs`; `src/sim/nodes.ts` `canDig`; `src/sim/enclosed.ts` `walledIn` (same ring, same answer).
- `src/render/lean.ts`: `leanScene` before each frame, `trim`, `keepInView`, `splitLand`, `inSections`, `deal`; new culled meshes are drawn once.
- `src/render/city/forest.ts`: `patchTrees`, `addTree`, `drawTree`, `hide`. `src/render/motion.ts` `setCircles`.
- `src/render/scene.ts` `viewPass`: the general's hands have a scene of their own (`viewScene`).
- `src/render/city/ground.ts`: `paint` (whole ground, see below), `restand` (now two frames late). `src/render/townView.ts`: `banksFor`, `depositsLate`.
- `src/render/autoQuality.ts` (rules in `AUTO`); `src/main.ts` `runAuto`, `pickQuality`, `setQuality`; `src/core/settings.ts` `quality: 'auto'`, `autoAt`.
- Tools: `tools/frame-bench.js` (all the cases below), `tools/slow-ticks.ts`, `tools/slow-frames.mjs`. Dev hooks: `openTown`, `scene`, `drawTimes`.
- Bot towns to measure: `town45.json` (day 45, Great Siege, 89 raiders, 64 buildings), `town36.json` (day 33, 38 raiders): in `C:/Users/Casec/AppData/Local/Temp/claude/s/245187597425/scratchpad/`, or grown again with `tick-times --grow`. Copy them into `dist/` after each build.

## Results so far (4x slower CPU, 1280x800 at pixel ratio 2, Medium; ms a frame)
| Case | Before | Now |
|---|---|---|
| 40 raiders at a closed stone wall, 10 s | avg 12.4, worst 39, 0 over 50 | avg 6.8, worst 46, 0 over 50 |
| Great Siege from above | avg 23.4, p99 52, worst 78, 5 over 50 in 10 s | avg 14.9, p99 26, worst 58, 1 over 50 in 20 s |
| Panning over the siege, 8 s | not measured | avg 17.2, p95 32.5, worst 72, 2 over 50 |
| The general's view, same town | avg 24.9 (after the first two commits) | avg 18.2, p95 26, one 221 ms frame |
| High quality: siege / general's view | not measured | avg 16.1 / 18.9 |
| Pulling down a house or storehouse | not measured | **a 2.6 to 2.7 s freeze each time** |

The "Now" column is the minified build, but for the wall and house rows, which are an unminified one with the last changes (Shared-out wall work). The rest was measured just before those.
Same-seed hashes unchanged throughout: town45 after 2 min `c1a513f5`, town36 after 4 min `01803f7c` (`node tools/tick-times.ts <file> --minutes=2` or `4`).
Passed before the last change: all 92 test files, `siege-check.ts 1 --quick`, typecheck, build. After it: typecheck and the sim, town and forest tests.

## What's left
1. **The freeze when a house goes** (and probably when one is placed or finished): `frame-bench` plan `['raze']`. Not traced yet; the likely cause is `paint` in `ground.ts`, which repaints the whole ground when any building but a wall or tower changes. Repaint only round what changed, or spread it over frames; the picture must come out the same. It matters in a siege, when raiders burn houses.
2. The general's view is still a little over 16.7 ms, with one 221 ms frame (once in two runs, not explained). Panning has frames of 45 to 72 ms.
3. Some 50 to 60 ms frames are pauses outside the game's code (probably memory clean-up): look at what is thrown away each frame, if it's cheap to fix.
4. Switching quality takes 65 to 85 ms, and 606 ms the first time to Low. Check Auto once in the game: that it holds a level, and what a step looks like.
5. Then once: full `npm test` (in parallel parts), typecheck, build, `siege-check`, both hashes, all of `frame-bench` on the minified build, one look from above and one through his eyes.
6. Docs: `GAME_DESIGN.md` row, `CODE_MAP.md` (`lean.ts`, `autoQuality.ts`, their tests), `TOOLS.md` (the three tools and the hooks), `DECISIONS.md` (Auto), open questions for milestone 14.
7. Show the owner before and after numbers and ask to push and merge. After a merge bring local `main` up to date too.

## Not checked
A real MacBook Neo, and a siege played start to finish.

## Owner playtest
A full winter siege, watching for hitches: when walls fall, when houses burn, when you press F, and while sliding the view.
