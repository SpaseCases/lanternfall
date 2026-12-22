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

## Part B: left to do
1. **Models:** a stable (3x3, a yard with a few horses standing in it, as many as `s.horses`, up to about 5) and a scout post (2x2, a small lookout). Stand-ins now: `townView.ts` draws them as the barracks and the storehouse ("7h part B").
2. **Cavalry in `unitView.ts`:** `lookOf` gives them a foot soldier's body now. Draw `LANCERS` (`WAR_LANCERS` when `squad.barded`) over `horseBody(coatFor(r))`: `7g-animals.md`, "What 7h does to draw one"; `crowdTest(n, { kind: 'lancer' })` in `main.ts` shows it done. Lance low when `u.timer > 0`; trot in formation, gallop when charging; fall on death. Motion radius for horses. **No look check of riders or horses (owner).** Then delete `horse-knight` (`RIDER_BAKES`, `CHARS`, `ANIMALS`, its test).
3. **Scouts in `unitView.ts`:** kind `scout` has no branch of its own yet; use a villager's body, walking or standing and looking.
4. **UI:** click a hidden region to send or call off a scout (`scout` command; `scoutProblem`, `scoutBound` in `scouts.ts`), with a mark on regions being scouted; buy horses (`horses`; `horseProblem`, `horseRoom`) at the stable or in the army panel, with the count; "Armour horses" on a cavalry squad (`bard`; `bardProblem` gives the reason). `armyPanel.ts`: `kitText` should say "1 horse". Build keys: scout post `,`, stable `.`.
5. **Check:** collision and clip checks on the two new buildings, one browser look (a fight with all four types, the scout UI on a phone-sized and a normal window), one frame time reading, build. Pictures in `milestones/7h-shots/`, sent to the owner in the chat.
6. **Docs:** `CREDITS.md` only if something new is used; notes for the next milestone (8), `GAME_DESIGN.md` status.

## Owner playtest (when back at the PC)
One fight with each type; scout and claim a region from a new camp.
