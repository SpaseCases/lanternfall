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

## Answers (owner, 2026-12-22: the recommended one each time)
Small camps grow a man a season up to 10. A stronghold pays gold, weapons, his banner for your hall, and the region to claim at once. In the Great Siege each one left has his own banner in the camp and leads his own part. No peace or tribute here (9t may). The map stays 768 m (settled 2026-12-21).

## Where things are
- `src/sim/config.ts`: `LORDS`, `HOLD`, `CAMP.grow/most`, `lordMix`.
- `src/sim/holds.ts` (new, pure from the land): `holdsOf` (three strongholds, stakes, gates, hall and tower tiles, men's spots), `campHold` (whose small camp).
- `src/sim/warlords.ts` (new): `nextPlan`, `lordOfRaid`, `lordStrength`, `growCamps`, `holdFell`, `siegeHosts`, `holdBrain`.
- `src/sim/raids.ts`: `stepSchedule`, `warn`, `pickSide`, `spawnFrontierRaid`, `spawnEdgeRaid` (a lord's band, its engines, `Raid.lord`, `Raid.hosts`).
- `src/sim/raiderTactics.ts`: `planEntries` (the Widow's weak wall), `stepBand` (the Hammer's men arrive with his ram), `attack`, `plunder`, `pickLoot` (the Rider), `shooterBrain` (also in a stronghold). `src/sim/siege.ts`: `engineBrain` (a catapult in an ordinary band).
- `src/sim/field.ts` `landBlocked` (stakes), `src/sim/nodes.ts` `onCampGround`, `src/sim/territory.ts` `spawnCamps`, `checkCamps`, `claimProblem`; `src/sim/army.ts` `campSoldier`, `clearLine`; `src/sim/lights.ts` `carriesTorch`; `src/sim/scouts.ts` `lookout`, `report`.
- Words: `src/ui/siegeWords.ts` `raidLine`, `campWords` (the region hover in `src/ui/hud.ts`). `src/sim/landWords.ts` (new): `LAND_SAY`, on its own because of an import cycle.
- `tools/lord-check.ts` (new), `tools/squad-check.ts` M; `test/holds.test.ts`, `test/warlords.test.ts`.
- Drawing: `src/render/townView.ts` `layoutCamps`, `src/render/siegeCamp.ts` `campPlan`, `src/render/siegeView.ts`.

## Part 1, the rules: done 2026-12-22 (branch `m8c-warlords`, not merged)
Everything in "Rules" plays in the sim, and the raid line, its tooltip and the region hover say whose band or camp it is and how to prepare. **Nothing new is drawn yet:** a stronghold still shows the small camp's model, with its stakes, hall and tower as invisible blocked ground. Don't merge before part 2.

Choices made while building (all in `DECISIONS.md`, "8c"): the first raid stays the wild's; each other raid (sieges aside) is one lord's turn, each once in every three; a beaten lord's turn is a plain band at 0.6; all his small camps cleared cuts his bands to 0.6; the Widow and the Hammer go for the main building, the Torchman for the frontier, the Rider for an outpost, or for what lies outside the walls, and he rides off when that's nothing; the Great Siege gets 10 men a lord on top of its own.

| Check | Result |
|---|---|
| 40 seeds | three strongholds on each, 300 to 484 m out, reachable |
| `lord-check` (4 seeds, 26 men) | 4/4: mending a town's one fault spares it most from its own lord. Harm before and after: thatch and the Torchman 10.1 to 7.2; dark and the Widow 2.9 to 0.9; gate and the Hammer 3.5 to 0.1; open and the Rider 5.3 to 2.0 |
| `squad-check` M (6 seeds) | 42 men against 15: 6/6; against 25: 5/6; 12 knights alone: 1/6. A to L as expected (4 seeds) |
| `headless-raid 10 12`, day and night | all beaten off |
| `year-runner 4 5` | nobody starves; 2 of 4 towns had a keep by year 5 (4 of 4 on `main`). Over 6 years all 4 do, on days 33 to 40, so it's 1 to 5 days' delay, not a block. For 9k |

Known, left for 9k: thatch passes narrowly (the Widow is spared 2.7, the Torchman 2.9). Engine towers alone are a trap against the Widow by night (1.2 to 7.5 harm in the gate town; the cause wasn't traced, probably the engine crews).
`migrate.ts` refuses every save before 25, and the old migration steps are gone.

## Part 2, the drawing: to do
**Look (owner's answers above):** strongholds are a ring of stakes with open entrances, tents, a hall, a watchtower and his banner. Four banners, each its own colour and emblem. Suggested: the Torchman orange with a torch, the Grey Widow grey with a black spider, the Hammer blue with a pale hammer, the Red Rider crimson with a white horseshoe. Readable from overhead.

1. **Strongholds**, new `src/render/holdModels.ts` (parts) and `holdView.ts`: one merged mesh each, from `holdsOf(valley)` (`stakes`, `hall`, `tower`, `gates`, `spots`, `front`). Called from `townView.ts` `layoutCamps`, which redraws when `campKey` changes. Skip strongholds in `landSolids.ts` `campsOf` (small model and circles). Reuse `SIEGE_PARTS` (`tentA` to `tentF`, `rack`, `stores`, `spit`, `totem`, `seats`, `cart`) and its helpers; `smoothGeometry` in `props.ts`. Tents near the stakes, off `spots` and the openings, with circles for `solid.camps`. The fire: `campFires` and `campFx` (as `MODELS.camp.fx`). Only once the region is revealed. Taken: a ruin, gone when the region is claimed.
2. **Banners**, new `src/render/bannerView.ts`, one instanced mesh a lord, called from `unitView.ts` beside `siege.begin`, `engine` and `finish`: at each standing stronghold (hall or tower, main opening), at each small camp with a `campLord`, on the back of one living man of each band (`Raid.lord`; in the Great Siege `Raid.hosts` `{lord, from, to}` unit ids), and one a lord left in the Great Siege's camp among his part of the tents (`siegeView.ts` `pitch`, `siegeCamp.ts` `campPlan`).
3. **Captured banners** at the main building for each `warlords[].beaten`, clear of all four of its models.
4. Dev hook: `spawnRaid({ size: 16, lord: 'widow' })`; `cmd({ t: 'clearCamp', region })` takes a stronghold.
5. **Tests:** pieces stay off the openings and off men's spots; the same plan each time.
6. **Checks, once at the end:** full `npm test`, typecheck, build, `collision-check`, `map-render`, one look in the production build, one round of fixes. The rules' checks above only again if `src/sim/` changes.
7. **Pictures** into `milestones/8c-shots/`, sent to the owner: each stronghold from above and at eye level, the four banners, a band of each on the march.
8. `main` has moved on since this branch was cut (planning commits): merge it in first. Then finish the docs, set row 8c built, commit, and ask the owner about merging and pushing.
9. Owner playtest: find out who is coming, prepare for him, then take his stronghold.
