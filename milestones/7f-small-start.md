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
