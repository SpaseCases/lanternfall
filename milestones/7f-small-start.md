# Milestone 7f: A small start (☁ Duet)

Notes written by Duet with 7e (2026-12-20), from `GAME_DESIGN.md` row 7f and its section "A slower start", `DECISIONS.md` (2026-12-16 re-plan) and `FEEDBACK.md`. Goal and done-when: the row.

## Owner's words (2026-12-16)
- "Start with something smaller than a big manner maybe just a house or a camp".
- "Make the starting area smaller"; "Claim only one region, make it harder to claim new regions with some prequalifying thing you need to make it just a bit slower."
- "Scout post or you can use squads. Also make spoils of battle from camps and such be a thing." (Scouting is 7h; spoils are here.)
- Settled in the re-plan: camp → hall → manor → keep, upgraded in place; the level caps regions held (camp 1, hall 3, manor 7, keep all) and unlocks buildings; each outpost costs more than the last; losing the main building at any level loses the game; the first raid is a small one in the first autumn.

## Where things stand
- **Start:** `createState` puts a full keep (3×3, 1000 hp) in the middle and claims the keep's region plus two neighbours (`startRegions` in `territory.ts`), each with an outpost. Raids start on day 1 at 11:00 with 8 raiders (`raidPlan` in `config.ts`).
- **Claims:** clear a region's camp, then build an outpost there (40 wood, 20 stone, always the same). No cap on how many.
- **Land:** `LAND.startWood` (900) and `startStone` (40) are checked over the start pair today, not the home region alone.
- **Unlocks:** every building can be built from day 1.
- **Spoils:** none. A cleared camp and a beaten raid give nothing.
- **The bot mayor** (`bot.ts`) claims a region whenever it runs out of room or needs ore or stone.

## Rules (proposed)
- **The main building** is one building kind (`keep`) with a level 0–3 (camp, hall, manor, keep), like 7c's wall grades, so pathing, raids and the loss rule keep working. Each level has its own model, size stays 3×3, hp rises (camp 300, hall 500, manor 750, keep 1000). Upgrading is a build site on the same spot: the old level stands and works until the new one is done.
- **Regions held:** camp 1, hall 3, manor 7, keep all. An outpost can't be placed past the cap ("Your camp can hold one region. Raise a hall to hold more.").
- **Outpost cost rises** with each region held: 40 wood + 20 stone for the first, then about half again for each after.
- **Unlocks by level:** camp: house, woodcutter, farm, storehouse, forester, roads, palisade; hall: quarry, gate, tower, stone wall, outpost; manor: mine, smelter, smithy, barracks; keep: everything else to come.
- **First raid in the first autumn**, small (about 5), then the schedule as now; spring and summer of year 1 are safe.
- **Spoils:** a cleared camp pays gold and food (more for the outer ring), a beaten raid pays gold and some weapons, shown in the log.
- **Save version bump** (older saves start a new town while the owner's rule holds).

## Checks
- Land checks over 40 seeds with one region: the home region alone holds `startWood` and `startStone` (lowered if needed and said).
- `year-runner 20 5` passes starting from a camp, and the bot reaches the keep level on every seed (it learns to upgrade).
- Tests: the region cap at each level, unlocks, losing at each level, outpost cost, spoils from a camp and from a raid, the first raid's day.
- `headless-raid` and `siege-check` keep using the test town (a full keep), so they stay unchanged.

## Questions (each has a recommended answer; silence keeps it)
1. **What does each level cost and take?** Recommended: hall 80 wood + 40 stone, manor 200 wood + 150 stone, keep 400 wood + 400 stone + 50 gold; each takes longer to build than the last (hall about a day, keep about a season).
2. **How hard is the first autumn raid?** Recommended: 5 raiders by day, aimed at the camp, so a palisade and a few villagers' worth of towers hold it.
3. **What do spoils pay?** Recommended: a camp gives 30 to 80 gold and 40 to 100 food (outer camps more); a beaten raid gives 3 gold per raider and a weapon for every fifth.
4. **Can you lose land by falling below a level?** Recommended: no. Levels only go up, and regions you hold stay yours; a lost outpost just loses its region as today.
5. **What does the camp look like?** Recommended: a ring of tents and a fire pit round a banner pole; the hall a long timber hall with a thatched roof; the manor a stone ground floor with a timber top; the keep as now.

## Owner's answers (2026-12-20)
"Go with all five": every recommendation above, as written.

## What was built (2026-12-20)
- **The main building** stays the `keep` kind with its level in `grade` (0 camp, 1 hall, 2 manor, 3 keep); `src/sim/seat.ts` holds the rules (`seatLevel`, `regionCap`, `lockedBy`, `costOf`, `raiseProblem`, `raise`, `onRaised`, `campSpoils`, `raidSpoils`). Numbers in `SEAT` and `SPOILS` in `config.ts`.
  - **Raise:** hall 80 wood + 40 stone (120 builder-seconds: under a day with one builder), manor 200 wood + 150 stone (300: two days), keep 400 wood + 400 stone + 50 gold (900: about a season with three builders). Paid up front; while it builds, the old level still counts and a scaffold stands round it. Hp rises to the new level's when done (300, 500, 750, 1000).
  - **Regions held:** camp 1, hall 3, manor 7, keep all. An outpost past the cap is refused: "Your main building can hold no more regions: raise it a level to hold more."
  - **Outposts** cost the base (40 wood, 20 stone) × (1 + 0.5 × each region held past the first).
  - **Unlocks:** camp: house, woodcutter, forester, farm, storehouse, palisade, **tower**; hall: quarry, gate, outpost, stone wall (and the upgrade); manor: mine, smelter, smithy, barracks. Locked tools show "needs a hall" on the build bar.
  - **Losing** the main building at any level loses the game, and the message names it ("The hall has fallen.").
  - A scripted test town (territory off) is a full keep with everything unlocked, so the test-town tools didn't move.
- **Start:** the home region alone, a camp, no outposts. `startRegions` returns `[0]`; `claimStartPair` claims the old start pair for tests. Land checks: the home region alone holds `LAND.homeWood` 900 in its woods and `LAND.homeStone` 1200 in outcrops (2,520 on every seed).
- **First raid:** day 4 (the first autumn) at 11:00, 5 raiders, aimed at the main building; then a night raid the next day at 22:00 with 10, and the old schedule after, shifted. A band marching on the main building comes out of the wild **60 tiles along its path** from it (`RAID_APPROACH`, about 75 s of marching) instead of at the valley's edge, which was about a day and a half away from a central camp.
- **Spoils:** a cleared camp pays 30–80 gold and 40–100 food (more from the 4th ring of regions out); a beaten raid pays 3 gold per raider and a weapon for every fifth. Both are in the log.
- **HUD:** a panel shows the level, regions held and the next raise's cost, with a Raise button (disabled with the reason); the build bar's costs update live.
- **Models** (`buildings.ts`, `SEAT_MODELS`): camp (a pavilion and ridge tents round a fire pit with a spit, banner pole, lean-to stores, hurdle fence), hall (plank hall on a stone sill, thatch, crossed gable horns, porch), manor (stone ground floor with quoins, jettied timber-framed top, tile roof, round stair tower), the keep as before, and a scaffold drawn over a raise. Software renders: `node tools/seat-preview.ts`.
- **Bot mayor** raises the town (first in its plan), saves stone and gold for the next level once it has the villagers for it, opens a second quarry while saving.
- **Save v12** (v11 and older start a new town).

## Decision made while building
- **Towers unlock at the camp, not the hall.** Answer 2 says "a palisade and one tower should hold them", but with towers locked until the hall, a camp has no towers in the first autumn, and a palisade alone is broken through on every seed (5 raiders kill a 300 hp camp in about 15 s). With the tower at camp level, a camp with a palisade ring and one tower holds on all 6 seeds checked. A palisade ring 11×11 tiles (80 wood) and a tower (20 wood, 10 stone) fit in the start's 200 wood and 50 stone.

## Check results (2026-12-20)
- `npm test`: 129 pass. `npm run typecheck` clean. `npm run build` fine.
- First autumn raid (6 seeds, the main building with a palisade ring 4 tiles out): camp, nothing: lost; camp, ring: lost on 6/6; **camp, ring + 1 tower: held on 6/6** (camp hp 176–300 left, all 5 raiders dead); hall, ring + 1 tower: held 6/6.
- A town that builds no defence loses on day 4. That's the design; the bot builds none, so the year runner keeps raids off as before.
- `headless-raid` (test town, 20 seeds) and `siege-check`: same outcomes as main; only hashes and timings changed.
- `map-render 1-40 --land`: all land checks pass.
- `year-runner 20 5` from a camp, raids off: **PASS**. 20/20 towns lost nobody to hunger over 5 years, and 20/20 raised their camp to a keep, on days 28–38 (the hall at once, the manor on days 16–22 in year 3, the keep in years 4–5; a year is 8 days). That's the bot's pace, which builds no army and claims slowly; a player saving on purpose gets there sooner; 60–127 villagers after 5 years (average 110).
