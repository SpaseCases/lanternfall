# Milestone 2: spike, siege pathing (☁ cloud, Opus 5.5 high)

## Goal
Prove that hundreds of attackers can path around the walls a player builds and react when a segment breaks. M1's raiders already follow one shared Dijkstra distance field (`src/sim/field.ts`), with buildings costed by how long they take to break. M2 turns that into real flow fields with the costs the siege needs, and measures them.

## The owner asked for
- "repel raiders and other armys", walls that get tested, breached and held (GAME_DESIGN.md, "What makes it fun").

## Read first
- `CLAUDE.md`, then `GAME_DESIGN.md` "Risks" row 1 and the M2 row (`grep -n "^## \|^### " GAME_DESIGN.md`).
- `milestones/1-greybox.md` "Result", especially "Notes for M2".
- `src/sim/field.ts`, `src/sim/units.ts` (`raiderBrain`, `breakCost`, `nextTile`), `src/sim/config.ts`.

## Open questions (answered on the PC when the Duet prompt is written; else ship on the recommended answer and record it)
1. **Damaged segments:** count a segment's *current* hp in its cost, so a band piles onto a weakened spot, with the field rebuilt at most every 0.5 s (recommended) / keep max hp.
2. **Rams in M2:** a greybox ram unit (slow, tough, big damage to gates only) to prove "rams target gates" (recommended) / leave rams to M8.
3. **Crowding:** push raiders apart with a spatial hash so a band spreads along a wall (recommended) / leave them bunched.

## Scope
- Flow field: cost field → integration field → a direction per tile, shared by every attacker going to the same goal.
- Walls and gates costly but breakable; rebuild on breach (and on damage, if Q1 says so).
- A headless siege check, `tools/siege-check.ts`: N attackers vs 3 wall layouts (closed ring, ring with a gap, double ring), over seeds. Each reaches the keep or breaches where expected. Rebuild time per breach measured at 64×64 and 128×128.

## Out of scope
Siege engines other than the test ram, squads, the general, art.

## Baseline
Before touching `src/sim/`: save `node tools/headless-raid.ts 20 12` and `--night` output and `npm test`, then diff after. Changes are expected (that's the point); explain each.

## Done when
- `npm test` passes, with new tests for each layout.
- `tools/siege-check.ts` numbers in Result: breach points per layout, rebuild ms per breach at both grid sizes (budget: under 2 ms at 64×64 on the PC).
- `npm run build` passes. PR on branch `m2-siege-pathing`; the PC session reviews and merges.
- **Owner playtest (PC, after merge):** leave a gap in a wall ring and watch a raid take it; close it and watch them breach. Report whether they look smart or silly.

## Verify
(filled in during the milestone)

## Result
(filled in at the end)
