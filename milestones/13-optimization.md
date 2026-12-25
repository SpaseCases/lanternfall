# 13: optimization pass

Branch `m13-optimization`. **Status: built, checked and merged (owner: "Push to main"); playtest left. What could still be done: `13b-more-optimization.md`.**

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
- `src/render/city/ground.ts`: `paint` (whole ground: a new town, season or keep), `repave` (roads), `paintAhead`, `restand` (grass, three frames late). `src/render/townView.ts`: `banksFor`, `depositsLate`.
- `src/render/autoQuality.ts` (rules in `AUTO`); `src/main.ts` `runAuto`, `pickQuality`, `setQuality`; `src/core/settings.ts` `quality: 'auto'`, `autoAt`.
- Tools: `tools/frame-bench.js` (all the cases below), `tools/slow-ticks.ts`, `tools/slow-frames.mjs`. Dev hooks: `openTown`, `scene`, `drawTimes`.
- Bot towns to measure: `town45.json` (day 45, Great Siege, 89 raiders, 64 buildings), `town36.json` (day 33, 38 raiders): in `C:/Users/Casec/AppData/Local/Temp/claude/s/245187597425/scratchpad/`, or grown again with `tick-times --grow`. Copy them into `dist/` after each build.

## Results (4x slower CPU, 1280x800 at pixel ratio 2, Medium unless said; ms a frame, minified build)
| Case | Before | Now |
|---|---|---|
| 40 raiders at a closed stone wall, 10 s | avg 12.4, worst 39 | avg 6.5, worst 43.6, 49.5 and 49.7 in three runs, 0 over 50 |
| Great Siege from above, 20 s | avg 23.4, p99 52, worst 78, 5 over 50 in 10 s | avg 13.1 to 14.1, p99 25, worst 68, 1 over 50 |
| Panning over the siege, 8 s | avg 17.2, worst 72 (part-way through 13) | avg 15.6 to 17.0, worst 62 to 69, 2 to 4 over 50 |
| The general's view, same town, 8 s | avg 24.9 (after two commits of 13) | avg 15.7 to 16.8, worst 50 |
| High: siege / general's view | avg 16.1 / 18.9 (part-way) | avg 13.6 / 15.8 |
| Pulling down a building | 2,675 | 44 to 62 |
| Placing a house / finishing it / laying a road | not measured | 94 to 106 / 50 / 56 to 75 |
| The first siege engine of a game | 264 to 294 | 50 to 63 |
| The season turns | about 2,300 | 459, once |

Same-seed hashes unchanged: town45 after 2 min `c1a513f5`, town36 after 4 min `01803f7c`. All 94 test files, typecheck, build and `siege-check.ts 1 --quick` pass.
Auto graphics in the game: High to Medium after 12 s of a slow siege (one frame of 357 ms), Medium to Low at 20 s (145 ms), then held; in a quiet town at full speed Low to Medium at 28 s and High at 54 s.

Measured in Playwright's Chrome with the CPU slowed the same way: the chrome-devtools one was in use. A page running the game in another browser adds about a third to every number; check for one first.

## What caused the last hitches
- **A building going or coming:** `paint` in `ground.ts` painted all 2.4 million texels again. Only the season, the roads and the keep mark the ground, so now nothing is painted for a building, and only the changed box for a road (`repave`).
- **The season:** the next one's ground and hills are painted a row at a time ahead (`src/render/ahead.ts`). A save loaded in a season's last two minutes or so still has some of it to do at once.
- **The one-off 221 ms frame:** all the siege engine models were built when the first engine came; now one a frame from the start.
- **Pressing F:** seven shaders were set up then; now while loading (`warm` in `lean.ts`).
- **A wall falling:** heavy frames next to each other show as one long one, so what follows is spread with quiet frames between (`FOLLOW` in `scene.ts`).

## Still over the target
- Single frames of 50 to 70 ms: about one in 20 s of siege, a few in the first second of a pan (one is the battle music being unpacked by the browser), and when a house is placed.
- Changing quality by hand or by Auto: one frame of 145 to 357 ms at 4x.

## Not checked
A real MacBook Neo, and a siege played start to finish.

## Owner playtest
A full winter siege, watching for hitches: when walls fall, when houses burn, when you press F, and while sliding the view.
