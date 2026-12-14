# Milestone 6c: Rules on the new land (☁ build, 🖥 check)

Written in the 2026-12-14 re-plan, finished by 6b's session. Goal and done-when: `GAME_DESIGN.md` row 6c. Read `milestones/6b-land.md` Result first.

## What 6b left you (`src/sim/landgen.ts`, `landRegions.ts`, `landChecks.ts`)
- `landFor(seed)` (cached, about 210–290 ms to build) gives a `Land`: `height` (m per tile), `mountain` (0..1), `flags` (`WATER`, `FORD`, `CORE`, `STEEP`, `FOOT`, `WILD`), `riverOf`, `rivers` (path, bed heights, fords, region pairs), `regionOf` (255 = mountain core, no region), `regions` (id, kind, name, heart, tiles, `wild`, `mountain`, `river`, `across`, neighbours, `camp`, wild `edge`), `bias` (same 4-float layout as M6's valley), `woods` and `rocks` (0..1 previews), `start` (the pair), `next`, `wildEdge`.
- `walkable(land, t)` and `buildable(land, t)` are the passability and build rules; use them in every flow field and in `buildProblem`/`landProblem`.
- Map from `Valley` to `Land`: `ring` is gone (use `across`, `camp`, `start`/`next`); `ridge` → `mountain`; `isWildEdge` → the `WILD` flag / `wildEdge`; the pass is just part of the wild edge.
- Owner's answers at the end of 6b: layouts approved as they are; **at most 5 fords on the main river, far borders share** (keep `LAND.fordEveryBorder` false); **about 10,000 trees**.
- `map-render --land` checks and draws it; `--cost` times a 384² field (16.4 ms) and estimates trees (about 17,800 at today's density).

## Scope
- Move the game to 6b's land: `GRID` 128 → 384, `valley.ts` replaced by the land-first generator (keep `valleyFor`'s caching and the regions' small saved records).
- Passability: water impassable except at fords, mountain cores impassable, steep tiles unbuildable, in every flow field (raider, ram, villager, leave) and in `buildProblem`/`landProblem`. Scripted test and siege towns (`territory: false`) ignore water and mountains.
- Start: the keep's region plus 6b's start pair claimed, each with a free finished outpost (so they can be lost like any other).
- Fog of war in the sim: a revealed flag per region; revealed when it is claimed, borders claimed land, or the general's tile enters it (M7 squads later). Raids may start in fogged land. The bot mayor only claims revealed regions.
- Save v7: v6 → v7 migration (shift 128 tiles in, re-derive regions, refund buildings on water or mountain, give claimed regions outposts, reveal per the rule), with a test from a real v5 save through v6 to v7.
- `OLD_OFFSET` re-centres itself (`(GRID - OLD_GRID) / 2`); check the test town, siege layouts and `headless-raid` edges still match.
- Retune `BOT_REACH` (36 tiles today) for 180 m regions until `year-runner 20 5` passes.
- Nodes: trees, stone and ore placed from the new land's `woods` and `rocks` (owner, end of 6b: **thin to about 10,000 trees**; today's density would give about 17,800), ore on the outcrops of ore regions (`LAND.outcropR` round the heart); never on water, fords or cores. `land.ts`'s `forestDensity`/`rockiness` read M6's valley; switch node placement to the land's fields rather than bending those.
- Renderer: only what keeps the game loading and readable (it draws no water until 6d). Region borders and HUD lines follow the new regions.

## Baseline first
Before any change: `npm test` runtime, `headless-raid 20 12` day and night, `siege-check --quick`, `year-runner 20 5`, saved to the scratchpad.

## Done when
`GAME_DESIGN.md` row 6c. Plus: tick time with 400 raiders and a field rebuild at 384² written down (don't optimize unless a tick passes about 33 ms or a tool can't finish).
