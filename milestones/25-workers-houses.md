# 25: Workers, houses and demolishing

Row in `GAME_DESIGN.md`. Branch `m25-workers-houses`. Opus 5.6, medium effort. Either Duet or the PC; planned for Duet beside 30 on the PC ("Two at a time" in `GAME_DESIGN.md`). Findings behind it: `milestones/23-three-reviewers.md`, entries Q1, Q2, Q4, Q5.

## The owner asked for
Picked from the reviewers' lists on 2026-12-27: Q1, Q2, Q4 and Q5. On demolishing: "Q4 second click", so no undo.

## Scope
1. **Workers on every workplace (Q1).** The building's panel says "Workers 1 of 2" with − and +. Nothing set means automatic, as today, and one press goes back to automatic. A set number is saved.
2. **What is stuck (Q2).** One list of the workplaces that stand idle and why, each a click away. The camera goes there and the panel opens.
3. **Woodcutters without trees (Q2).** They let their workers go, and hire again by themselves once a tree has grown or logs lie in reach. Placing a woodcutter shows the trees in its reach, as a quarry shows its stone.
4. **Demolishing (Q4).** The pointer says what comes back ("back: 10 wood · 5 people lose their home"), and a finished building needs a second click. Sites, waiting sites, roads, fields and rubble still go with one.
5. **Upgrade many houses (Q5).** One tool for a whole street, with the number of houses and the total price shown before anything is paid.

## Open questions (ask first, recommended answer first)
1. **You set a number and there are too few hands. Who goes short?** A: the workplaces on automatic; the numbers you set are filled first, and a line warns you when that leaves the farms short. B: nobody is moved; your number is only the most it may take, so + does little while hands are short.
2. **How do you pick the houses to upgrade?** A: drag a box over them, see the count and the price, let go to order. B: a button in a house's panel, "Upgrade all huts", for the whole town.
3. **The stores can't pay for all of them. What then?** A: it upgrades as many as they can pay for, nearest the main building first, and says how many are left. B: nothing happens until there is enough for all.
4. **What belongs on the list of what is stuck?** A: only what you can do something about (no trees, stone or ore left, stores full, no workers though you set some, its road cut off). B: every idle workplace, short waits for flour or iron too.

## Where things are
Read with `tools/outline.ts`.
- **Jobs:** `src/sim/economy.ts`: `assignJobs` (fills by `JOB_ORDER`, then as built), `slots` (none for a spent quarry or mine; a woodcutter is missing there), `jobAt` (the oldest woodcutter with work comes early: it must not be one without trees), `release`, `setNote`, `planJob` (its `woodcutter` case says "No trees left in reach."). `roomFor`: the most a workplace holds.
- **The command:** `staff` in `src/sim/sim.ts` and `types.ts` sets `b.staff`. Today it is only an upper limit, and a new building starts at its full number, so "automatic" and "set to 2" look the same: a set number needs its own mark in the state. Used by the engine panel (`src/main.ts`, `enginePanel.ts`), `engines.ts` (`b.staff = …` when an engine is mounted or taken off) and the bot (`staffing` in `src/sim/bot.ts`): those three must keep working.
- **Trees and logs in reach:** `pickTree` with `WOOD_REACH`, `pickLogs` (20), `treesOn` in `src/sim/nodes.ts`.
- **The glow while placing (18):** `SPOT_TOOLS` and `spotsFor` in `src/render/nodeSpots.ts` (pure), drawn by `spotView.ts`.
- **Demolishing:** `demolish` in `src/sim/build.ts` works out what comes back and pays it in one go: split the sum off, so the pointer and the sim say the same. The tool: `src/game/buildTool.ts` (its `demolish` branches in the click and in `update`). Since 24, `demolish` also calls `retarget`: raiders on their way to that building pick another.
- **Upgrades:** `src/sim/upgrades.ts`: `nextStep`, `stepProblem`, `buildUp`. The `upgrade` command: `upgrade` in `walls.ts`. The panel's button: `better` in `src/ui/buildingPanel.ts`.
- **Build bar:** tabs and tools in `mountHud` (`src/ui/hud.ts`). Since 24 every tab's tools share one place in `.build-drawer` and the bar grows with the open one; Walls, with 10 tools, is 1178 of the 1256 px there are at 1280 wide. An 11th tool on Walls would wrap; Homes has 7.
- **Camera:** `camera.focus`, or `camera.glide` (24). Home and back: `src/game/homeKey.ts`.

## Notes
- **Automatic must not change where nothing is set.** Test it against the old order: same seed, no set numbers, same workers.
- The free hands (`s.reserve`, in the Stores sheet) are kept back first today. Say in the panel when they are why a place stays empty.
- A treeless woodcutter: looking for trees every tick for every hut is slow. Look again when a tree has grown or been felled near it (`s.nodeRev`), or about once a second.
- "First wood": in a small town one woodcutter is filled before the builders' hut. If it has no trees, the next one with trees takes its place.
- The second click must be on the same building and within a few seconds. Moving to another building starts over. The rubble button and the general's own actions don't change.
- One order upgrades many: one command with the houses in it, so it replays the same. The price in the tool and the price paid come from one function.
- The list's words come from each building's `note`. 26 builds the message history, so don't add one here.
- State changes bump `SIM_VERSION` (48 after 24). If 30 has merged first and changed it too, take the next number. No migration is needed before 1.0, but saves from 45 on have opened so far, and a one-line step keeps it so.
- Keep out of `src/render/general/`, `generalHud.ts` and the fog: 30 works there at the same time.

## Out of scope
Message history and saves (26), upgrading walls in one go, hiring by name, priorities between kinds of work, balance.

## Done when
- Tests: a set number holds while hands are short and through a save; automatic filling is unchanged where nothing is set; a treeless woodcutter lets go and hires again; what the demolish tool promises is what comes back; one click leaves a finished house standing and the second takes it; one order upgrades many houses, stops at the stores and charges what it said.
- `npm test`, typecheck and build, once at the end; same-seed, save and purity tests among them.
- 📷 A workplace's panel with − and +, the list of what is stuck, the trees in reach while placing a woodcutter, the demolish words, the upgrade box over a street with its price.
- 26's notes file written (`milestones/26-messages-saves.md`), with its questions.
- **Owner playtest:** staff a church while hands are short, then upgrade a street.
