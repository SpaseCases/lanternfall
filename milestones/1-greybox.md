# Milestone 1: greybox core loop (🖥 PC only, Opus 5.5 high)

## Goal
A playable grey-box version of the core loop: build a little town with walls, watch villagers work, then hold off one day raid and one night raid. Boxes only, one flat valley, the real overhead camera. It also sets the architecture every later milestone builds on: the pure sim, the fixed tick, the general-as-a-unit rule, and versioned state.

## The owner asked for
- "a medivel city builder and tower/seige defense", with walls, an economy and towers, "repel raiders and other armys".
- "a 3d property to where you can zoom in and look around the map".
- "they should also be able to raid in the day".

## Read first
- `CLAUDE.md` and `GAME_DESIGN.md`: the sections "The game", "Hard limits" and "Risks" (`grep -n "^## \|^### " GAME_DESIGN.md`).
- `game-design` `reuse-catalog.md`. Copy these, each with a `// From ...` header:
  - Saltline `src/sim/rng.js`: seeded random (port to TS).
  - Saltline's sim purity test (`grep -rln "Math.random" C:/Users/Casec/Desktop/OnlineDefuse/test`).
  - Park Laps `src/core/loop.ts`: fixed-tick loop with interpolation.
  - Park Laps `src/core/settings.ts` and `src/core/storage.ts`: versioned settings and safe storage.
  - Park Laps `src/core/pointerOrbit.ts`: drag to orbit, the camera base.
  - Park Laps `src/ui/fps.ts`: FPS meter.
- Read each file before copying; they may have changed since the catalog was written.

## Open questions (asked in the question round at the start of the milestone)
1. **Sim tick rate:** 30 Hz (recommended; M4 measures whether the general's melee needs more) / 60 Hz / 20 Hz.
2. **Build grid:** square tiles about 2 m across (recommended) / free placement that snaps to the grid / hex tiles.
3. **Placing walls:** drag a line and it fills with segments that snap to the grid, with gates placed onto a segment (recommended) / place one segment at a time.
4. **Camera keys:** WASD or arrows to pan, right-drag to orbit, wheel to zoom from high overhead to street level (recommended) / edge-scroll plus middle-drag / your own.

## Scope
- Vite + TypeScript + Three.js project; Node test runner with a quiet reporter; `npm run dev`, `preview`, `test`.
- `src/sim/` is pure: state is plain JSON with `version: 1`, a seeded random number generator stored on the state, a fixed tick, and the purity test.
- Flat valley, one keep. Grid build mode for a house, woodcutter, quarry, wall segment, gate and archer tower, with costs in wood and stone.
- Villagers (boxes) walk to the woodcutter or quarry and carry wood or stone to the keep. Houses add villagers.
- A season clock (a short test year) and a day/night cycle (lighting only, greybox).
- Raiders: one band in daylight and one at night, from the map edge. Simple grid pathing toward the keep. A wall segment or gate in the way gets attacked (segments have health and show damage by colour). Archer towers shoot the nearest raider in range.
- The keep has health. Lose screen if it falls; "raid survived" when a band dies.
- The overhead camera (orbit, pan, zoom) with pause and 1×/2×/3× speed.
- A dev hook, `window.__lanternfall`: `state`, `step(n)`, `spawnRaid(cfg)`, `hash()`.
- A headless runner, `tools/headless-raid.ts`: runs a seeded town plus raid and prints the outcome and a state hash.
- Units are stored so a player-driven unit fits later: every unit acts from an input command (the general in M4 just gets the player's commands).

## Out of scope
- Flow fields and smart breaching (M2), art and the look (M3), the general (M4), a full economy (M5), regions (M6), squads (M7), siege engines (M8), saves and menus (M10).

## Baseline
New project, so there's nothing to baseline.

## Done when
- `npm test` passes, including the purity test and a determinism test (the same seed gives the same hash twice; different seeds give different hashes).
- `tools/headless-raid.ts` runs 20 seeds: raiders reach and damage a wall segment, and archers kill some of them. The numbers go in Result.
- Browser check on the production build at the stand-in profile (4× CPU slowdown, 1280×800, pixel ratio 2): 60 fps with the town plus 50 raiders. Read the frame time from the FPS meter or the dev hook, not a screenshot.
- Commit (no push).
- **Owner playtest:** build a wall with a gate and two towers, then survive one day raid and one night raid. Report whether the camera feels good for building, and whether placing walls is fiddly.

## If it's too big
Split into 1a (project, sim, grid build, camera, villagers) and 1b (raids, wall health, towers, headless runner). Write the 1b handoff here.

## Verify
(filled in during the milestone)

## Result
(filled in at the end: what changed, numbers, what's left, open questions for M2)
