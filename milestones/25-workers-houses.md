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

## Open questions (answered 2026-12-27: "A for all four")
1. **You set a number and there are too few hands. Who goes short?** A: the workplaces on automatic; the numbers you set are filled first, and a line warns you when that leaves the farms short. B: nobody is moved; your number is only the most it may take, so + does little while hands are short.
2. **How do you pick the houses to upgrade?** A: drag a box over them, see the count and the price, let go to order. B: a button in a house's panel, "Upgrade all huts", for the whole town.
3. **The stores can't pay for all of them. What then?** A: it upgrades as many as they can pay for, nearest the main building first, and says how many are left. B: nothing happens until there is enough for all.
4. **What belongs on the list of what is stuck?** A: only what you can do something about (no trees, stone or ore left, stores full, no workers though you set some, its road cut off). B: every idle workplace, short waits for flour or iron too.

## Where things are
Read with `tools/outline.ts`.
- **Jobs:** `src/sim/work.ts`: `JOB_ORDER`, `shareOut` (set numbers first, then automatic), `slots`, `hasTrees` and `treesInReach` (remembered per hut until `nodeRev` or `gridRev` changes), `spent`, `setStaff`, `farmsShort`, `stuckPlaces`. `src/sim/economy.ts`: `assignJobs` hands out what `shareOut` says.
- **The command:** `staff` with `set: true` for the player's own number; without it, automatic. `Building.set` in `types.ts`.
- **Pulling down:** `refundOf` and `isSite` in `src/sim/build.ts`, with `engineRefund`, `fieldRefund` and `pastureRefund` beside their own rules. The second click: `TwoClicks` in `src/game/twoClicks.ts`. The words: `src/ui/demolishWords.ts`.
- **Many houses:** `streetPlan` and `upgradeHouses` in `src/sim/upgrades.ts`, the command `upgradeHouses` with the houses' ids. The tool is `buildup` in `src/data/tools.ts`; `boxed` and `updateStreet` in `src/game/buildTool.ts`; the words: `src/ui/streetWords.ts`.
- **The panel's row and the stuck list:** `src/ui/workWords.ts` (words), `buildingPanel.ts` (`workRow`), `src/ui/stuckList.ts`, wired in `src/main.ts`.
- **Trees in reach:** `spotsFor` in `src/render/nodeSpots.ts` takes the place where the hut is held.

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

## Result
Built as answered. Save version 52 (31 took 50, 32 took 51); saves from 45 on still open.
- **Workers:** − and + in every workplace's panel, and Automatic, which is lit while nothing is set. Under it, why a place is short: hands kept free, the numbers you set, or too few people. When your numbers leave the farms short, a message says so, and so do the farms' panels, the panels that hold the hands, and the stuck list.
- **The stuck list** is a small button in the left column ("4 workplaces are stuck") that is only there when something is. It opens a line for each; a click goes there and opens the panel. A place you set to 0 isn't listed.
- **Woodcutters** without trees or logs in reach let their workers go and hire again by themselves. While you place one, the trees in reach glow and are counted.
- **Demolishing:** "Hut: back: 35 wood, 10 stone · 2 people lose their home. It takes two clicks", then "Click again to pull it down" for 4 seconds. Every finished building asks, walls and lamp posts too.
- **Build up houses** is a tool on the Homes tab, without a key. Green: will be built up; gray: can't be paid for yet. A house too dear for what is left is passed over for the next.
- **The words by the build bar** (owner: "Fix color, then merge") lie on plain paper when they are only good to know: a price, what is in reach, where to click. Problems stay red: a place that won't do, stores too short, nothing in reach, and all the demolish words. `BuildTool.calm` says which; whatever isn't marked calm is red.

**Tried in a real browser** (headless Chromium on Duet's machine, the production build, software 3D, by mouse, in a bot town of 14 days): the workers' row, the stuck list and its glide, one click and two on a house (and one click after waiting too long), the box over a street, a woodcutter in hand. No errors in the browser's log. The pictures in `25-shots/` are the real game, at 1280×800, pixel ratio 1 and low graphics. For `stuck-list.jpg` the quarry's stone was taken away by hand and the three woodcutters put back on automatic; for `street-price.jpg` the stores were set to 130 wood and 60 stone.

**Checked:** the whole test run, types and build. With 31 merged in, three tests failed. Two of them expected the old rule and were changed: `townLife` watched a hut without trees work (it now watches the quarry in the morning), and `waiting-view` asked for a woodcutter's spots without a hut in hand. Then 32 was merged in too and the whole run was done again: only the third still fails. That one, `viewModel` ("generalGear.ts is what its builder makes"), fails on `main` too on Duet's machine. For the same reason the building site test in `economy.test.ts` uses a farm instead of a treeless hut. New tests: `workers`, `pulldown`, and three in `upgrades`.

**Not checked:** frame time, a real graphics card, walls and lamp posts pulled down by mouse (the rule is the same one and is tested), how the 4 seconds feel.

**Owner playtest:** staff a church while hands are short, then upgrade a street. Also: does the second click annoy you on walls, and is 4 seconds enough?
