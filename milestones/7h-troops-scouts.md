# 7h · Troops and scouts

Branch `m7h-troops-scouts`, started 2026-12-22 on the PC (owner on their phone). Row: `GAME_DESIGN.md`, 7h.
Part A: rules and tests. Part B: drawing, UI, pictures, frame time.

## Owner's answers (2026-12-22)
- **Scouting:** "Click a region". The scout post has up to 2 scouts on foot; click a hidden region and one goes, looks, reports camps and deposits, comes home. A squad marched there scouts it too. Neighbours start hidden; a scout can be killed.
- **Scout post:** at the camp, cheap (30 wood).
- **Horses:** bought for gold. Stable at the manor, holds 10, about 15 gold each. Cavalry kit: a horse, a weapon, an iron. A horse that lives goes back on disbanding.
- **Look:** their own words: "Plain until upgrade, armored cavalry has more health".
- **Mid-build:** "Don't worry about how the cavalry units or horses look, they have already been approved". So no look check of the riders or horses: draw them as they are.

## Decided while building
- A scout is a villager who sets out when asked and goes back to work after, so a small town doesn't lose two workers for good.
- The upgrade is per squad: 2 iron a rider, needs a finished stable. New riders of that squad pay it too; it comes back on disbanding.
- Squad types are now `pike`, `knight`, `archer`, `cavalry` in the code (were `spear`, `sword`, `archer`).
- `Squad.side` 1 is an enemy squad: only for mock battles today (`squad` command with `side: 1`), there for 8 and 8c.
- `claimStartPair` (tests and tools) still shows the neighbours, a new town doesn't.

## Where things are
- `config.ts`: `SOLDIER`, `VS`, `CAVALRY`, `HORSE`, `SCOUT`, `BUILDINGS.stable/scoutpost`.
- `army.ts`: `train`, `sendHome`, `bard`, `foesOf`, `blow`, `soldierBrain` (gallop and charge). `units.ts`: `applyInput` (speeds).
- `scouts.ts`: `sendScout`, `stepScouts`, `scoutBrain`, `scoutNear`; horses: `stable.ts` (`buyHorses`).
- `territory.ts`: `freshRegions`, `claimProblem` ('hidden').
- `bot.ts`: `claimNext` scouts first.

## Part A result (2026-12-22): rules and tests, done
- `npm test`, typecheck, all `squad-check` scenarios (6 seeds) and `year-runner 4 5` pass (nobody starves, 4 of 4 towns reach a keep and use a scout post; the bot raises no army, so it builds no stable). The build passes.
- Mock battles, 10 a side, 6 seeds (`squad-check --only=L`): pikes beat cavalry 6/6 (8 or 9 left), cavalry beat archers 6/6 (all 10 left), knights beat pikes 6/6 (8 to 10 left), cavalry against knights 4/6. Lopsided on purpose for now; tuning is 9k's.
- Knights are now 75 hp and 2 iron (were 60 and 1). Cavalry: 60 hp, +35 armoured; trot 3.4 m/s, gallop 5.5; lance 30 after 1.2 s at the gallop, not against pikes.
- Save version 21, with a migration.
- Towers now shoot only raiders and rams (before: anyone but villagers, soldiers and the general).

## Part B result (2026-12-22): drawing and UI, done
- **Models:** `city/horseYard.ts`: `stable` (1,636 triangles; horses stand at `STALLS` in its yard, up to 5) and `scoutPost` (1,460). Clip check and `collision-check 1,2` pass.
- **Riders:** `unitView.ts` (`rideOf`, `riding`, `fallen`, the cavalry branch) and `riderActs.ts` (`rideGait`). Trot in formation, gallop at a foe with the lance low, now and then a rear on a blow. A man killed falls with his horse and sinks away after 14 s. Horses take 0.7 m of room (`motion.ts`).
- **Scouts:** a villager's body who walks there, then looks about.
- **UI:** click hidden land to send a scout, click again to call him off (`main.ts`, `clickGround`); an eye marks the region (`territoryView.ts`); the land line says what a click does. Army panel: horses, Buy 1, Buy 5, Armour horses. Enemy squads no longer show in the panel.
- **Fixed on the way:** the build bar is three rows at 1280 wide and covered the army panel and the messages; they now sit above it whatever its height (`--bar-h`).
- `horse-knight`, its bake and its test are gone.
- **Frame time** (one reading, production build, 4x CPU slowdown, 1280x800x2, this PC's RX 6800 XT, headless Chrome): 160 soldiers in one fight, 40 of them mounted: 69 fps on average, 95% of frames under 19.5 ms, worst 78 ms, GPU 3.9 ms, 194 draws. The same town before it: 151 fps. The worst frame is probably bodies loading (not looked into). Riders have no light far body yet; that is for the optimising pass.
- `npm test`, typecheck, build and `test:animals` pass. Pictures: `7h-shots/`.
- **Not checked:** a scout being killed on screen, armoured riders in the game, a real phone. At a phone's size (844x390) the build bar takes half the screen and the speed buttons run off the edge: true before 7h too, no milestone covers it.

## Owner playtest (when back at the PC)
One fight with each type; scout and claim a region from a new camp.
