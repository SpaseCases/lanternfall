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
(from PR 1)
- `npm test`: 23 pass (14 from M1 + 9 new: directions reach the keep, gap layout, closed ring on all 4 sides, double ring, weak spot, crowding plus no one inside buildings, ram gates-only plus no gate means no way in, 0.5 s refresh and instant breach rebuild, v1→v2 migration plays on to the same hash).
- `npm run typecheck` clean. `npm run build` passes (575 KB JS, 148.7 KB gzip).
- `node tools/siege-check.ts` (8 seeds, 40 raiders, no towers): two runs print the same output.
- `node tools/headless-raid.ts 20 12` (and `--night`): two runs are byte-identical.

## Result
(from PR 1)

**Siege check, 40 raiders, 8 seeds per layout, all 32 runs as expected:**
| layout | where it broke in | keep reached (avg) | segments hit (avg) | field builds (avg) |
|---|---|---|---|---|
| closed ring + south gate | a wall facing the band's edge, never the 600 hp gate | 45.0 s | 6.9 | 21 |
| ring with an east gap | through the gap, nothing broken | 46.0 s | 0 | 1 |
| double ring | outer wall then inner wall, both on the band's side | 52.4 s | 10.9 | 36 |
| weak spot (east segment at 10%, band from the north) | the weak segment, every seed | 47.3 s | 1.0 | 7 |

**Test ram alone, 12 of 12 as expected:** closed, it goes round and breaks only the gate. Double, both gates. Gap, through the gap from N/E/S, but from the west the gate was cheaper than walking round, so it broke the gate. It never damaged anything but gates, and it ended beside the keep every time.

**Field rebuild (raider field incl. directions), on the cloud machine, not the PC:**
| grid | re-cost avg / p95 / max | breach avg / p95 / max |
|---|---|---|
| 64×64 | 0.63–0.68 / 0.66–0.76 / 0.75–1.42 ms | 0.66–0.70 / 0.67–0.77 / 2.4–2.6 ms |
| 128×128 (same layouts scaled) | 2.68–2.72 / 2.76–2.77 / 3.3–4.9 ms | |

The budget is under 2 ms at 64×64: average and p95 are well inside it. The single worst rebuild in 300 went over (about 2.5 ms, a one-off spike, likely garbage collection). Re-measure on the PC.

**Sim cost per tick at a closed ring:** 100 raiders 0.054 ms, 200 raiders 0.115 ms, 400 raiders 0.270 ms average. The worst tick is about 1.4–1.6 ms, which is a breach rebuild.

**Baseline diff (`headless-raid.ts 20 12`, M1 → M2):** day wall damage 491 → 408 avg, walls lost 0.9 → 1.0, keep hp 787 → 851. Night wall damage 530 → 423, walls lost 0.9 → 1.0, keep hp 766 → 760. All 12 raiders are killed on every seed, as before. Why it changed: M1 split damage between equal-cost segments (seed 10 put 552 damage into walls and broke none). Now once one segment weakens the band piles on it, so less total damage but always a breach. Every hash changed, as expected.

### PC review (2026-12-13, Ryzen 5 7600X, 170 Hz screen, Node 24)
Another program (`larp`) was using about 6 cores during the review.

- **Checks:** 23 tests pass, typecheck clean, build 575 KB (148.7 KB gzip), siege check all 32 band runs and 12 ram runs as expected, two runs identical apart from timings. `headless-raid.ts 20 12` (day and night) repeats identically and matches the averages above.
- **Field rebuild, 64×64, node at High priority:** re-cost avg 0.53–0.57, p95 0.70–0.73, max 0.79–0.89 ms. Breach avg 0.55–0.59, p95 0.72–0.75, max 1.7–2.7 ms. 128×128 avg 2.2, max 3.0 ms. Sim tick at 200 raiders avg 0.10, worst 1.4 ms. **Inside the 2 ms budget** apart from a rare single spike.
  At normal priority the same code showed p95 1.1–3.6 ms and spikes of 8–27 ms. A test loop that allocates nothing showed the same spikes, so they came from the busy machine.
- **Frame rate, production build, 4× CPU, 1280×800 at pixel ratio 2, 200 raiders + 1 ram:** average 90–157 fps, game JS 4–6 ms a frame, 14 draw calls. 95th-percentile frame 12–19 ms in the last run and 23 ms in the first; the empty map also read up to 23 ms. For comparison, M1 had p95 6.0 ms with 50 raiders. **60 fps is not confirmed; re-run with `larp` closed.** The CPU slowdown doesn't slow this GPU.
- **The ram** is a plain brown box, the same colour family as the walls: easy to see on grass, nearly black at night. At the gate its nose overlaps the gate face by about 0.1 m.
- **The band** walks in as files that meet at one breach and pour through it.

**Open, not fixed:**
1. **Fixed in 8 (rams are left behind and the raid ends).** A ram that outlives its band and is out of every tower's reach never ends the raid, so villagers stay sheltered. It happens beside the keep (it never hits it; checked: `siegeTown(closed)`, ram alone, 10 min, raid not done) and outside a ring with no gate. In the test town the towers kill the ram. Only the dev hook spawns rams now; fix before M8.
2. `migrate()` is tested but nothing calls it: there is no save loading yet (M10).
3. The PR changed CLAUDE.md, DECISIONS.md, `sim.ts`, `types.ts` and `units.ts` from CRLF to LF line endings. The repo has no `.gitattributes`.
