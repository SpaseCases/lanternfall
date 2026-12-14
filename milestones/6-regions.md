# Milestone 6: Regions and territory (🖥 PC, owner's call)

Goal and done-when: `GAME_DESIGN.md` milestone row 6 (`grep -n "Regions and territory" GAME_DESIGN.md`). The plan marked M6 ☁ cloud; on 2026-12-14 the owner chose to build it in the PC session ("Build M6 Regions here"). The owner asked for: a valley generator with 10–14 regions, bandit camps, outposts and claiming, the frontier rule (raids hit frontier regions only), a top-down map render tool first, and (2026-12-14) "groves, rock areas and resource nodes placed per region".

## Answers (question round, 2026-12-14, all the recommended ones)
1. **Layout: mountain back.** A high ridge closes the north (no way through) except one pass in the north-east. Raids come from the south, east and west edges and the pass. About 12 regions: the keep region in the middle, an inner ring, an outer ring. Back regions under the ridge stop being frontier once their neighbours are claimed.
2. **Size: 256 m, 128×128 tiles** (was 64×64). Regions about 70 m across. Flow-field rebuild was about 2.2 ms at this size in M2 (budget 2 ms): measure, and spread or cache if needed. Every tree moves and the raid hashes change.
3. **Camps: the general and a command.** Bandits guard their camp and fight the general when he comes near (M4 combat). A `clearCamp` command does the same for the bot mayor, tests and the dev hook. M7's squads take over later.
4. **Raids: frontier raids, old checks kept.** A raid comes out of the wild next to a frontier region and attacks that region, outpost first (the keep for the keep region). The scripted test town and siege layouts keep the old "any edge, march on the keep" raids behind a flag, so `headless-raid` and `siege-check` stay comparable.

## Read first
- `src/sim/land.ts` (the land's pure functions), `src/sim/nodes.ts` (placement), `src/sim/raids.ts`, `src/sim/field.ts` 136–245 (caches, raider field), `src/sim/units.ts` 40–100 (raider brain), `src/sim/town.ts`, `src/sim/migrate.ts`, `tools/terrain-preview.ts` (PNG writer).

## Plan (decisions; see Result for what landed)
- **Valley generator** `src/sim/valley.ts`, pure integer maths (no trig): region sites from the seed on fixed direction tables (keep at the centre, inner ring ~4–5, outer ring ~7), a warped Voronoi by integer squared distance, fragments merged so each region is one connected piece. Region kinds (forest, hills/stone, ore hills, meadow, fields) by seed with a stone and an ore region in reach. The tile → region map is derived from the seed and cached (not saved); the state keeps the regions' small records.
- **Per-region land:** forest density and rockiness are scaled by a blurred per-region weight, so forest regions hold the woods, hill regions the rocks, ore seams sit in ore regions. The ridge (north) and the pass are drawn by the renderer from the same valley.
- **State v6:** `regions` (kind, site, claimed, camp), `camps`, `territory` flag (off for scripted test towns: build anywhere, old edge raids). Units gain `camp`. Raids gain `region`, `target`, `leaving`. Grid 128. Migration v5 → v6 shifts an old town 32 tiles into the middle and claims every region it touches.
- **Claiming:** a new `outpost` building, placed only in an unclaimed region next to a claimed one with its camp cleared; the region is claimed when the outpost is finished. Other buildings only on claimed land. An outpost destroyed loses the region.
- **Frontier:** claimed and next to an unclaimed region or a wild edge (south, east, west, the pass).
- **Raids (territory on):** pick a frontier region, spawn at the nearest wild edge, head for its outpost (keep in the keep region) on a per-goal raider field; when it falls the band walks back out to the wild and the raid ends.
- **Camps:** one per outer region, about half of the inner ring; bandits are raiders with `camp` set, guarding it and fighting the general within reach. Cleared when they're all down.
- **Map render tool** `tools/map-render.ts`: regions, kinds, borders, frontier, camps, outposts, nodes, keep, ridge and pass, to PNG. Checks: every region one connected piece, adjacency graph connected, keep region holds the test ring, every region reachable from the keep on the raider field.

## Baseline (before any change, 2026-12-14)
Saved in the session scratchpad: `headless-raid 20 12` day and night (avg wall damage 408, keep hp 851.2, 12/12 killed, 65.6 s), `siege-check --quick` (12/12 as expected), `year-runner 20 5` (all pass; bot towns about 57 houses, 20 farms, 10 storehouses by year 5).

## Done when
- Tests pass, incl. the frontier cases, v5 → v6 migration, valley checks over seeds.
- Map render PNGs checked (several seeds).
- `headless-raid` and `siege-check` outcomes as before (legacy flag), or each change explained.
- `year-runner 20 5` still passes with territory on (the bot claims regions).
- Build and typecheck clean; a browser check at 1280×800; frame time measured with the bigger valley.
- Owner playtest: clear a camp as the general, build an outpost, watch a raid hit the frontier.

## Progress log
(updated after each step)
- **Step 1 (done): valley generator and map tool.** `src/sim/valley.ts` (warped Voronoi, fragments joined, hearts by interior depth, kinds, names, camps, blurred land lean), `src/sim/territory.ts` (claims, frontier, outposts, camps, bandit brain, `valleyChecks`), `tools/map-render.ts` + `tools/png.ts`. Tuning in `config.ts` `VALLEY`/`CAMP`. Grid 128, trees 1800. Findings while tuning: the ridge had to wrap down the west and east edges (`ridgeWrap` 36 tiles) or the north corner regions touched the wild; one outer site is pinned north-north-west (direction 11.2–11.8 of 16) and the pass moved to x 94–116 so 40/40 seeds have a safe back region; hills/ore regions get a rock outcrop round their heart (`outcrop` 0.4 within 7 tiles, after the blur) because noise alone left some hill regions with 0 stone. `map-render 1..40`: all checks pass, 48 back regions over 40 seeds.
- **Step 2 (done): state v6, rules, raids, tests.** `types.ts` (territory, regions, territoryRev; unit `camp`; raid `region`/`target`/`leaving`; `clearCamp` command), `state.ts` (`createState(seed, {territory})`, camps spawned, `onRemoved`), `build.ts` (`landProblem`, `onPlaced`; walls only on claimed tiles), `economy.ts` (`onFinished` on finish and `finishAll`), `sim.ts` (bandits: `banditsWake` → `raiderVsGeneral`, else `banditBrain`; `checkCamps` after deaths; walked-off raiders `raid = -2` not counted as kills), `field.ts` (`raiderField(s, goal)`, `leaveField`), `raids.ts` (frontier raids; legacy raids at the old 64-tile box edge `OLD_OFFSET` = 32), `town.ts` (test and siege towns territory off, layouts +32), `migrate.ts` (v5 → v6; `migrate(raw, to)`), `bot.ts` (claims regions: `claimNext`, `BOT_REACH` 36). `land.ts` knolls 3.0 → 2.0 (the 256 m valley had 0.51 per m slopes, 1.9 m footings). Tests: old-rule tests run with territory off (`plain()` in sim tests, `town()` in economy tests); the old save tests migrate to v5 then `addV6` (`test/v6.ts`).
- **Checks after step 2:** `npm test` all pass. `headless-raid 20 12`: same walls hit, damage, kills on every seed day and night; keep hp/time differ on 4 of 40 runs (raiders can now step outside the old valley's edge). `siege-check --quick`: identical (closed 45.0 s, gap 46.0, double 52.4, weak 47.3; rams 12/12). `year-runner 4 3`: PASS, 42–54 villagers, 2–6 outposts.
- **Step 3 (done): renderer, HUD, hooks.** `src/render/territoryView.ts` (border ribbons: red frontier, faint gold between yours, faint pale between the rest; hidden in first person); camps and cleared camps in `townView.ts` (fires feed the glow and night lights as torches); `world.setLand()` in `scene.ts` rebuilds terrain, floor, grid lines, woods and grass when the town's seed changes (`main.ts` watches `state.seed`); the forest now draws all 1800 sim trees (`VALLEY_TREES = NODES.trees`), undergrowth ×3 and grass ×2 for the 4× area. HUD land line (`Land 7/13 regions · 6 frontier`, then the hovered region and what it needs); dev hooks `.clearCamp(r)`, `.regions()`. No trees or rocks within 4 tiles of a camp's heart (sim and renderer). "F · Take the general" moved up off the build bar's second row (it covered the Outpost button).
- **Step 4 (done): tests.** `test/territory.test.ts`, 10 tests: valley checks over 24 seeds, camp ground clear, the start (keep region frontier, camps manned), outpost and land rules, claiming and losing, back regions safe behind claimed neighbours, camps cleared by command and by kills, bandits fight the general, a frontier raid marches on its outpost and goes home when it falls, a genuine 64-tile v5 save migrating to v6. Found and fixed: woken bandits beyond their own 7 m melee range stood at the fire; they now run at the general (`banditChase`).

## Result (2026-12-14)
Built. All done-when checks pass except the owner playtest.
- `npm test` all pass (incl. 10 new territory tests); `npm run typecheck` clean; `npm run build` clean.
- `map-render 1..40`: every valley check passes (48 safe back regions over 40 seeds). PNGs for seeds 1–3 in `milestones/6-regions/`.
- `headless-raid 20 12` day and night: same walls hit, wall damage and kills on every seed. Keep hp and time differ on 4 of 40 runs, because raiders can now step outside the old valley's edge. Day avg keep hp 858.8 (was 851.2).
- `siege-check`: identical outcomes (12/12 as expected; rams 12/12). Field rebuild at 128×128: avg 1.83 ms, p95 1.96 ms, max 3.2 ms (budget 2 ms: the average fits, single rebuilds can go over). Sim tick with 400 raiders: avg 0.19 ms, worst 3.7 ms (a field rebuild in that tick).
- `year-runner 20 5` with territory on: PASS, 20/20, nobody hungry. Avg 108 villagers at year 5 (118 before: outposts cost wood and stone, ore lies in ore regions further out); 1–6 outposts per town.
- Browser (preview build, 1280×800 at pixel ratio 2, Chrome, 4× CPU slowdown, RX 6800 XT): avg 6.5 ms, p95 6.6 ms, JS 3.4 ms, 77 draw calls, about 3.5 M triangles (shadow pass included). A 40-day bot town (108 villagers, 7 regions): 126 draw calls, avg 6.5 ms (no slowdown). Land rebuild for a new seed works with no console errors. Triangles by quality, empty town overhead at 13:00: **Low 2.30 M / 62 draws, Medium 3.53 M / 77, High 3.86 M / 77** (M3c's test view was Low 0.96 M, Medium 1.75 M, High 1.92 M: about 2× now, from 1800 valley trees and the undergrowth for 4× the area). 4× CPU slowdown doesn't load the GPU, and this PC has an RX 6800 XT: **measure on the MacBook Neo when it arrives**, and thin the valley woods by quality if it misses 60 fps.
- Land rebuilds don't leak: six `newTown()` calls kept 82–83 geometries and 9–10 textures (`.memory()` hook); JS heap back to 84 MB after collection.
- Camps follow the slope: ground under a camp falls up to 0.84 m (123 of 393 camps over 0.3 m, seeds 1–40), so each is tilted to the slope and set down to the lowest point of the ring under it (left over: median 0.08 m, worst 0.48 m). Close-ups of a held camp and a ruin checked: nothing floats.
- `valleyChecks` now also asks for a camp-free region beside the keep's with room for an outpost (the first claim needs no fight): 40/40 seeds pass.

## Follow-up (2026-12-14)
The owner found the regions, the start and the map too small. Re-planned as 6b (land-first generator, `milestones/6b-land.md`), 6c (rules, `6c-land-rules.md`) and 6d (look, `6d-land-look.md`). The open question on outpost-less claimed regions is answered there: free outposts.

## Owner playtest
1. Press F to take the general, walk to a bandit camp (the HUD's hovered-region line says which regions have one) and kill its bandits. Report: do they come for you and fight fairly, and does the camp turn into a ruin when they're down?
2. Build an outpost (O) in the cleared region next to your land. Report: is it clear where you may build it, and does the border turn from red to gold when it's finished?
3. Wait for a raid (or `__lanternfall.spawnRaid({size: 12})`). Report: does it come out of the wild next to a red (frontier) region and go for that region's outpost? If the outpost falls, do the raiders walk off?
4. Overall: does the bigger valley feel too empty or too slow to cross?

## Open questions for Milestone 7 (army and squads)
- Bandits that chase the general to the edge of their leash turn back, then wake again a step later: they can dither at about 17 m from their fire. Fine for M6; M7's squads may want a proper "alert" state.
- Single field rebuilds at 128×128 reach 3.2 ms (budget 2): with several raids on several frontier regions there are more per-goal fields. Spread rebuilds over ticks if M7's squads add more goals.
- Towns migrated from v5 have their claimed regions with no outpost (`outpost = -1`): raids there go for the keep, and those regions can never be lost. Give them a free outpost on load, or accept it?
- Should lost regions keep their buildings (now they stay, standing on land you no longer own), or should they burn or go to the bandits?

