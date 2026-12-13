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

## Answers (question round, 2026-12-13)
1. Tick rate: **30 Hz**. Owner: "30hz unless the computer can handle more". The rate has to be one fixed number for every computer (same seed, same result; saves), so it can't change per machine. It's one constant (`TICK_HZ` in `src/sim/config.ts`); M3/M4 measure the headroom on the Neo stand-in and raise it if there's room.
2. Build grid: square tiles 2 m across.
3. Walls: drag a line that fills with grid-snapped segments; gates go onto a segment.
4. Camera: WASD or arrows pan, right-drag orbits, wheel zooms from high overhead to street level.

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
- `npm test`: 14 tests pass (purity scan of every `src/sim/*.ts`, determinism, JSON round-trip mid-raid, build rules, drag walls, gate and demolish, villager hauling, houses, villagers use the gate, the day/night raid schedule, wall damage and tower kills, keep falls, player-driven unit).
- `node tools/headless-raid.ts 20 12` and `... 20 12 --night`: the scripted test town (a closed 17×17 ring with a south gate, 2 towers) vs 12 raiders, 20 seeds each. Running it twice gives byte-identical output.
- Browser check: production build (`npm run preview`, port 4180) in Chrome through chrome-devtools, CPU 4× slowdown, 1280×800 at pixel ratio 2. Town of 73 buildings with 4 towers, then 2 bands of 25 raiders (50 on screen). Read `__lanternfall.stats()` after 12 s and 22 s.

## Result (2026-12-13)
**Built:** Vite + TypeScript + Three.js 0.186 project. A pure 30 Hz sim (`src/sim/`) with plain-JSON state `version: 1`, a seeded random on the state, every player action as a command (it applies while paused too), and units that act from a `UnitInput` (brain or player: the general in M4 is `ctrl: 'player'`). 64×64 grid of 2 m tiles; house, woodcutter, quarry, drag-line wall, gate (replaces a wall segment; villagers pass, raiders don't), archer tower, demolish (half refund). Villagers haul wood and stone to the keep and shelter in it during raids. Houses add 2 villagers. Short test year: 150 s days, 2 days a season; lighting follows the clock and the ground and trees follow the season. Raids: a day raid (day 2, 11:00, 8 raiders, about 3 min in at 1×), a night raid (day 3, 22:00, 10), then one a day alternating, +3 each. Raiders follow a Dijkstra distance field to the keep where a building costs the walk it would take to break it, so they take a gap if it's short and hack through a wall if not. Towers shoot homing arrows. Lose screen when the keep falls. Overhead camera (WASD/arrows, right-drag or Q/E, wheel 5–150 m, tilts to street level close in), pause and 1×/2×/3×, HUD, build bar with ghosts, FPS meter, dev hook, headless runner.

**Numbers (12 raiders vs the test town, 20 seeds):**
| | wall hit on | archers killed | wall damage avg | segments lost avg | keep hp avg (of 1000) | raid length |
|---|---|---|---|---|---|---|
| day | 20/20 seeds | 12/12 on every seed | 491 | 0.9 | 787 | 68 s |
| night | 20/20 seeds | 12/12 on every seed | 530 | 0.9 | 766 | 69 s |
With 25 raiders the same town loses its keep (avg keep hp 2). First tuning (walls 160 hp, raider 6 dmg) let a band through a segment in about 2 s, so walls went to 400 hp, gates 600, towers 500, keep 1000, raider damage 4/s.

**Performance (stand-in profile, 50 raiders):** 170 fps, frame 5.88 ms average, p95 6.0 ms, worst 6.0 ms. The game's JS 1.1 ms a frame, the sim 0.03 ms, 20–21 draw calls, 19.7K triangles. The CPU slowdown doesn't slow this PC's GPU, so the GPU side is unmeasured until M3 or a real Neo.

**Not checked by Claude:** how the camera and wall-dragging feel with a real mouse (owner playtest below). Only Chrome; Safari is M3's question.

**Notes for M2 (pathing):**
- `src/sim/field.ts` is one shared distance field per goal, cached per state and rebuilt on `gridRev`. Costs use a building's *max* hp, so damaged segments don't attract raiders yet.
- Raiders don't push apart: a band bunches on one segment. They don't attack villagers or towers on purpose, only what's in their path.
- `breakCost` in `src/sim/units.ts` turns hp into tiles of walking.
- The fields are rebuilt in full on any building change. M2 should measure that time at 64×64 and at a bigger map.

**Owner playtest:** `npm run dev` (or `npm run preview` after `npm run build`). Build a wall ring with a gate and two towers, a woodcutter and a quarry, then survive the day raid (about 3 min at 1×) and the night raid. Report: does the camera feel good for building, is placing walls fiddly, and can you read what's happening at night?
