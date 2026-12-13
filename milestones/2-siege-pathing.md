# Milestone 2: spike, siege pathing (☁ cloud, Opus 5.5 high)

## Goal
Prove that hundreds of attackers can path around the walls a player builds and react when a segment breaks. M1's raiders already follow one shared Dijkstra distance field (`src/sim/field.ts`), with buildings costed by how long they take to break. M2 turns that into real flow fields with the costs the siege needs, and measures them.

## The owner asked for
- "repel raiders and other armys", walls that get tested, breached and held (GAME_DESIGN.md, "What makes it fun").

## Read first
- `CLAUDE.md`, then `GAME_DESIGN.md` "Risks" row 1 and the M2 row (`grep -n "^## \|^### " GAME_DESIGN.md`).
- `milestones/1-greybox.md` "Result", especially "Notes for M2".
- `src/sim/field.ts`, `src/sim/units.ts` (`raiderBrain`, `breakCost`, `nextTile`), `src/sim/config.ts`.

## Decisions (the owner's answers, 2026-12-13; nothing left open)
1. **Damaged segments:** yes, hit weak spots. A segment's cost uses its *current* hp, so a band piles onto a weakened spot; the field is rebuilt at most every 0.5 s of sim time (ticks, not wall clock).
2. **Rams:** add a test ram in M2. A greybox unit, slow and tough, that targets gates only and does big damage to them.
3. **Crowding:** spread out. Raiders push apart through a spatial hash so a band spreads along a wall.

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
(filled in during the milestone; a cloud build puts these in its PR note and the PC review copies them here)

## Result
(filled in at the end; a cloud build puts these in its PR note and the PC review copies them here)
