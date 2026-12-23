# Milestone 8c: Rival warlords and their strongholds (☁🖥 Duet or PC, 📷)

Notes written on the PC, 2026-12-21. Goal and done-when: `GAME_DESIGN.md` row 8c. After 8 (raider types, tactics, scouts) and 8a (engines, the Great Siege), before 9k.

Owner, 2026-12-21, picked "Rival warlords" from a list and added: "Maybe the map should be bigger if there are rival warlords. How would the camps work and should they be bigger?"

## Where things stand (measured 2026-12-21, seeds 1-8)
- The valley is 768 m a side with 15 to 17 regions. **6 to 13 of them hold a camp**, 132 to 484 m from the main building, each with only 4 or 6 bandits who guard it and never raid.
- **Raids don't come from camps.** They come out of the wild edge (`spawnFrontierRaid`), so clearing camps never makes raids easier.
- **There is room on today's map:** on all 8 seeds at least 5 camps sit 300 m or more from the main building. Spacing between them and flat ground weren't checked.
- **A bigger map costs a lot:** 1024 m is about 1.8 times the tiles. A raider path rebuild takes 16 to 17 ms today and would take about 30, nearly a whole tick (33 ms).

## Rules
- **Three warlords per town,** picked by the seed from four. Each has a name, a banner colour and a favourite way to fight:

| Warlord (working names) | Favours | Prepare with |
|---|---|---|
| The Torchman | fire arrows and torch-bearers | stone, gaps, wells |
| The Grey Widow | night raids, few lights, the weakest wall | braziers, dogs, lookouts |
| The Hammer | rams and engines | tower engines, riding out |
| The Red Rider | horsemen who hit the frontier and leave | pikemen, outposts |

  Wells (9c) and dogs (9r) come later; until then the rest of each answer has to be enough.
- **Strongholds:** three far camps become big ones, 300 m or more out and apart from each other: 15 to 25 men, tents, a hall, a watchtower, a banner, and a ring of stakes with open entrances. The stakes are blocked ground, not walls to break: squads have no order for breaching, and that belongs to Conquest mode.
- **The other camps stay small.** Each belongs to the nearest warlord and flies his banner. Clearing one makes his raids smaller.
- **Raids come from a warlord,** from his stronghold's direction, keeping 7f's rule for how close a band appears (`RAID_APPROACH`). Scouts (8) say whose band it is and what it brings.
- **Taking a stronghold** ends that warlord's raids and pays big spoils. The wild still sends plain raids, so the game never goes quiet.
- **The Great Siege still comes.** The warlords left join it with their own men and engines, so each one beaten makes it smaller.

## Checks
- `map-render` over 40 seeds: three strongholds on every seed, far enough out and apart, on ground that fits, reachable by land.
- Tests: warlord picks by seed, camps by owner, raid size after clearing camps, raids after a stronghold falls, the siege with 0 to 3 warlords left, save bump, same seed same game.
- `squad-check`: a set piece for taking a stronghold; a full army wins most, one squad loses.
- `headless-raid` with each warlord: each one hurts a different kind of badly built town the most.
- 📷 each stronghold from above and at eye level, the four banners, one band of each warlord on the march.
- Owner playtest: find out who is coming, prepare for him, then take his stronghold.

## Questions (each has a recommended answer; silence keeps it)
1. **Bigger map?** Recommended: no, keep 768 m. There's room for three strongholds, and a bigger map means slower paths and longer marches with little to see. If the 40-seed check fails, use two strongholds on that seed.
2. **Do small camps grow if you leave them?** Recommended: yes, slowly: one more man a season up to 10, so clearing early is easier.
3. **Can you make peace or pay them off?** Recommended: not here. Paying tribute could be a town event (9t).
4. **What does a beaten warlord leave you?** Recommended: gold, weapons, his banner to hang in your hall, and the region, which you can claim at once.

## From 8a (added 2026-12-22)
- The Great Siege is `raidPlan`'s year 5 (`siegeForce` for men and engines); `Raid.siege` and `Raid.great` mark it. A warlord's own men and engines would go on top of `siegeForce`.
- Camp layouts, tents and banners for strongholds: `src/render/siegeCamp.ts` and the camp pieces in `siegeModels.ts`.
- **Question: how do the warlords show in the Great Siege?** Recommended: each one left has his own banner in the camp and leads his own part of the army. Beating him takes that part away.
