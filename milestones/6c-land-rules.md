# Milestone 6c: Rules on the new land (☁ build, 🖥 check) — outline

Outline written in the 2026-12-14 re-plan. **6b's session finishes this file** at its end (its Result and open questions decide the details). Goal and done-when: `GAME_DESIGN.md` row 6c.

## Scope
- Move the game to 6b's land: `GRID` 128 → 384, `valley.ts` replaced by the land-first generator (keep `valleyFor`'s caching and the regions' small saved records).
- Passability: water impassable except at fords, mountain cores impassable, steep tiles unbuildable, in every flow field (raider, ram, villager, leave) and in `buildProblem`/`landProblem`. Scripted test and siege towns (`territory: false`) ignore water and mountains.
- Start: the keep's region plus 6b's start pair claimed, each with a free finished outpost (so they can be lost like any other).
- Fog of war in the sim: a revealed flag per region; revealed when it is claimed, borders claimed land, or the general's tile enters it (M7 squads later). Raids may start in fogged land. The bot mayor only claims revealed regions.
- Save v7: v6 → v7 migration (shift 128 tiles in, re-derive regions, refund buildings on water or mountain, give claimed regions outposts, reveal per the rule), with a test from a real v5 save through v6 to v7.
- `OLD_OFFSET` re-centres itself (`(GRID - OLD_GRID) / 2`); check the test town, siege layouts and `headless-raid` edges still match.
- Retune `BOT_REACH` (36 tiles today) for 180 m regions until `year-runner 20 5` passes.
- Nodes: trees, stone and ore placed from the new land (about 9× the trees); keep them off water and mountain cores.
- Renderer: only what keeps the game loading and readable (it draws no water until 6d). Region borders and HUD lines follow the new regions.

## Baseline first
Before any change: `npm test` runtime, `headless-raid 20 12` day and night, `siege-check --quick`, `year-runner 20 5`, saved to the scratchpad.

## Done when
`GAME_DESIGN.md` row 6c. Plus: tick time with 400 raiders and a field rebuild at 384² written down (don't optimize unless a tick passes about 33 ms or a tool can't finish).
