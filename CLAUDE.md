# Lanternfall

A medieval frontier city builder with siege defence: build and claim regions in spring and summer, hold off raids (day or night) and a winter siege, and drop into your general in first person. Browser game.

## Read first
- `GAME_DESIGN.md`: the design, hard limits, risks, and the **milestone list with ☁/🖥 flags and status**. Use `grep -n` to find a section, then read that range.
- The current milestone's notes: `milestones/<n>-<name>.md`.
- `DECISIONS.md` headings (why things are the way they are), and the newest entries in `FEEDBACK.md`.
- Skills: `game-design` (building and checking), `game-planning` (the question round at a milestone's start), `working-efficiently`.

## Stack
- TypeScript, Vite, Three.js. Node tests (set up in M1).
- Hosting: Firebase Hosting (set up in M13). Every asset is bundled locally; the school network blocks GitHub and many CDNs.

## Hard limits
- **60 fps on a MacBook Neo** (A18 Pro, 5-core GPU, 8 GB, 2408×1506). Until real ones arrive, measure on the **production build** (`npm run preview`) in Chrome at 4× CPU slowdown, 1280×800, pixel ratio 2.
- **The simulation is pure and seeded:** a fixed tick, plain-JSON state, no `Math.random`, `Date.now`, `performance.now` or DOM under `src/sim/`. A test enforces this. Rendering reads the sim state and never writes it.
- **The general is a normal sim unit** driven by player input commands. Switching between overhead and first person changes only the camera and the input routing, never the sim.
- **Saves are the versioned sim state.** Any change to the state shape bumps the version and adds a migration with a test. **For now (owner, 2026-12-14: "no one has played yet"):** a bump may drop older saves instead; `migrate` refuses them cleanly and the game starts a new town (test that). Back to migrations once people play.
- Art is built in code or comes from CC0 sources (every row goes in `CREDITS.md`). Sound is synthesized. No accounts and no online play in v1.

## Commands
- `npm run dev`: dev server. `npm run build` then `npm run preview`: the production build, for every performance check. `.claude/launch.json` has both (dev 5180, preview 4180).
- `npm test`: Node's test runner with the dot reporter, so it prints only failures. Node 24 runs the `.ts` files directly (type stripping: import with `.ts` extensions, no enums).
- `npm run typecheck`: the app plus `test/`, `tools/` and `src/sim` under Node types.
- `node tools/headless-raid.ts [seeds=20] [size=12] [--night]`: the test town vs one raid per seed; prints wall damage, kills, keep hp and a state hash per seed.
- `node tools/year-runner.ts [seeds=20] [years=5]`: M5's check. The bot mayor grows a town per seed with raids off; PASS if nobody leaves hungry on any seed; writes the resource curves.
- `node tools/map-render.ts 1-40 --land [--no-png] [--verbose] [--cost]`: 6b's check. The 768 m land generator alone: PNGs into `milestones/6b-land/`, the land checks per seed, ranges of regions, fords and how much wild edge the river cuts off; `--cost` times a 384² flow field and estimates trees.
- `node tools/map-render.ts [seeds=1,2,3] [outDir=milestones/6c-land-rules] [--bot=days]`: the game's town on the land (6c). Top-down PNG per seed (regions by kind, river, fords, mountain cores, fog dimmed, borders, frontier in red, camps, nodes, buildings), the land checks plus `townChecks` (start land claimed with outposts, no camps there, fog = start land and its neighbours, a claimable region left).
- `node tools/siege-check.ts [seeds=8] [attackers=40] [--quick]`: M2's check. A band vs the closed, gap and double-ring layouts plus a weak-spot case (no towers), where each one broke in and whether that's expected; a lone test ram per layout; field rebuild ms at 64×64 and 128×128; sim ms per tick with 100/200/400 raiders.
- `node tools/bake-characters.ts [--only=raider]`: bakes the cast into `public/units/*.bin` (4c: low-poly only, every look draws them; bone frames in shared Float16 `frames-<hash>.bin` files named in each header); its two source files (Ranger skeleton, UAL clips) are committed in `reference/quaternius/`, so any checkout (Duet too) can bake; `--kaykit` bakes M3's KayKit cast into `reference/baked-kaykit/`.
- `node tools/weapon-preview.ts [outDir] [unitsDir] [--only=sword|axe|bow|grips|arrow|third|army]`: software renders of the general's first-person arms (rest, guard, each strike, and each stroke and the full draw from outside), fist close-ups, the arrow alone and his baked bodies, for checking without a browser.
- `node tools/cast-check.ts [--only=name]`: 4b: bakes in memory and checks torch tilt, open edges, grips and weapon angle per clip, and clearance (body pieces into other bones' cores).
- `node tools/asset-shot.ts <id> [--angles=4] [--size=360] [--out=asset-shots] [--season=] [--clip=] [--phase=] [--pose=]`: 7b: one model checked without a browser: triangles, size, parts that touch nothing, floating groups, same-plane faces of different colours, then one PNG from 4 sides (the general also from his eyes). `--list` prints the ids; a wrong id prints the closest. **Use this first for any model check** (~0.8K tokens a model).
- Asset viewer (7b, dev only): `http://localhost:5180/viewer.html?m=<id>`, every model in `src/dev/catalog.ts` with the game's looks, season, night, wireframe; people as `clips=idle,chop&ang=0,90,180`; the general `pose=block&eye=1`. `window.__viewer.show(id)` draws a model and resolves after a frame (works in a hidden pane); `viewerReady` after the first.
- Socket viewer (7b B, dev only): `http://localhost:5180/viewer.html?tab=sockets`: the general's shield keys (gizmo, his eyes and outside, live hold checks) and crowd items' offsets (typed; Save bakes that person and runs cast-check). Saves `src/data/sockets.json` through the dev server (POST `/__sockets`); `window.__sockets` has `draft()`, `state()`, `nudge(dx, dy, dz)`, `save()`.
- `node tools/shield-preview.ts [outDir] [--holds] [--arm]`: 7b C: the first-person shield without a browser: `--holds` the built hold at rest, block and both strikes, from his eyes and from in front (`hold-built.png`); else the rest options sheet. `node tools/shield-measure.ts`: per pose (rest, block up/down, each swing, standing and walking) the failing frames, the forearm's lie on the board, the face's angle, the turn about the bar.
- `node tools/baseline-check.ts`: 7b B's identity check: a full bake and the weapon sheets against `milestones/7b-baseline/` sums. PASS when nothing changed.
- `node tools/forester-preview.ts [outDir] [seed=1]`: 6e: software renders of the forester's lodge and a forester planting a felled wood over a season (flat ground, not the game's look).
- `node tools/wall-preview.ts`: 7c: software renders (no browser) of palisade and stone wall runs (straight, 45°, shallow, corner), gates open and shut and as a gatehouse, a road through a wall, the test town's ring, the timber gate close, towers on walls and the fire lookout, and the placing ghosts, into `milestones/7c-shots/`.
- `node tools/squad-check.ts [seeds=6] [--only=A,B,...]`: M7's check. Squads in set pieces over seeds (A hold the line, B archers screen, C break and rally, D flank, E man the walls, F guard the gate, G clear a camp, H recruit) plus a determinism run; PASS/FAIL per scenario.
- `node tools/army-render.ts [seed=1] [outDir]`: M7: top-down frame strips of four squad fights (hold, archers, flank, walls), no browser.
- `tools/crowd-bench.js`: M3's look × crowd benchmark, run in the page with chrome-devtools `evaluate_script` `sourcePath` on the preview build.
- Dev hook in the browser: `__lanternfall.state`, `.step(n)`, `.spawnRaid({size, edge, rams})`, `.cmd(command)`, `.hash()`, `.stats()` (fps, avg/p95/worst ms, JS ms, draw calls), `.setSpeed(n)`, `.pause(bool)`, `.newTown(seed)`, M5 `.botTown(seed, days)` (a bot-grown town, raids off); M6 `.clearCamp(region)`, `.regions()`, `.memory()` (live geometries, textures, JS heap); M3 render-only hooks `.setLook(name)`, `.viewClock(hour|null)`, `.viewSeason(season|null)`, `.camPose('overhead'|'street'|pose)`, `.loadTown('test'|layout)`, `.crowdTest(n, opts)`, `.crowdShadows(bool)`, `.gpuName()`, `.setQuality(name)`, `.propCount()`; 6d `.landSpots()` (ford middles, a mountain foot in revealed land and the yaw that faces it); M4 hooks `.firstPerson(bool)`, `.look(yaw, pitch)`, `.fpInput(partial GeneralInput|null)` (overrides the general's input), `.showGeneral(bool)` (draw his body in first person); M7 `.squads()`, `.recruit(type, size)`, `.order(id, order, x, z)`, `.spawnSquad(type, size, x?, z?)`, `.selectSquad(id)`; round 5 `.advance(seconds)` (paused: step the sim and the animation clock, for frame strips), `.bodies()`, `.clipCheck()` (units inside obstacles, drawn vs sim), `.nightLights()`; 4b hook `.setCrest({field, charge})` (the knights' crest colours, render-only); `stats().gpuMs` is GPU time per frame. `?seed=N` fixes the town's seed, `?look=lowpoly|pixel|pixel-fine|voxel` the look, `?quality=low|medium|high` the graphics level.
- Performance check: chrome-devtools MCP `emulate` with `cpuThrottlingRate: 4` and `viewport: "1280x800x2"`, reload, then read `stats()`. The built-in browser pane can't throttle the CPU and caps its own frame rate.

## Git, pushing and deploys
- Commit at the end of each milestone. **Ask the owner before any push or deploy.** A push to `main` deploys to the public GitHub Pages site (https://spasecases.github.io/lanternfall/).
- ☁ milestones are built by Duet on branch `m<N>-<name>` as a PR (`game-design` `workflow.md` section 3). Never build a milestone that `GAME_DESIGN.md` marks "☁ Duet". **No separate PC review (owner, 2026-12-16; overrides `workflow.md` 3d):** Duet checks its own work, writes the next ☁ milestone's notes in the same PR, sends the screenshots its row lists (📷), and the owner merges on GitHub. Before merging, the PC checks only the row marked "🖥 look check" (7h: looks and frame time, short, no code review) or a PR that asks for it; the rest it looks at when its own next milestone starts (`GAME_DESIGN.md`, "Who builds").

## Code map
(add a row per file as the code grows; mark any file over ~400 lines "read by range")

| File | What it is |
|---|---|
| `src/sim/config.ts` | Every tuning number: tick, grid (384 tiles of 2 m since 6c), day length, building stats and costs, raider, test ram, tower, raid schedule (`raidPlan`), path refresh, breach spread, crowding |
| `src/sim/types.ts` | The state shape (`SimState`, `Building`, `Unit`, `UnitInput`, `Command`) |
| `src/sim/state.ts` | `createState(seed)`, add/remove buildings and units, `emit` events |
| `src/sim/sim.ts` | `step(state, commands)`: one tick; `applyCommands` (also used while paused) |
| `src/sim/build.ts` | Place, drag-wall, gate, demolish; `buildProblem`, `wallPlan` (the ghost reads these) |
| `src/sim/units.ts` | Raider and ram brains (the villager brain moved to `economy.ts` in M5) (raiders spread along a wall by `BREACH_SPREAD`), `applyInput` (the one move/attack step; attackers can't step onto buildings) |
| `src/sim/field.ts` | Flow fields (cost → integration → direction per tile) for raiders, rams and villagers, cached per `gridRev`/`pathRev`; `breakCost`; `refreshPathCosts` (hp → `pathHp` every 0.5 s); 6c `landBlocked` (water off fords, mountain cores; all open when territory is off), `walkableNear`; villager/tile fields capped at 32; fields searched only as far as the asking unit (`limit`, `covers`: pass its tile as `from`); a field keeps only the window it reached: read it with `distAt`/`nextAt` |
| `src/sim/crowd.ts` | Spatial-hash crowding: raiders push apart, rams push raiders |
| `src/sim/migrate.ts` | Save migrations, one step per version from `OLDEST`; 7c: v10, anything older throws `OldSaveError` (owner: a new town starts for now), so `STEPS` is empty |
| `src/sim/roads.ts` | Roads: `roadMask`, `isRoad`, `roadPlan` (drag line minus buildings), `buildRoad` (free), `removeRoad`, `clearRoads` (a building replaces road) |
| `src/sim/combat.ts` | Building damage, towers, arrows |
| `src/sim/land.ts` | M5: the render relief's pure functions (relief, forest density, rockiness); 6d: `landSurface` (corner heights from the sim's tiles, water surface and flow, `smoothShores`), `splitAD`, `terrainHeight` reads it inside the valley; past the edge `edgeMountain`. Render-only: nothing in the sim calls it |
| `src/sim/nodes.ts` | M5: resource nodes placed from the seed (6c: from the land: `keptTree` shared with `forest.ts`, 10,000 trees, stone on rock plus `homeStone` outcrops, ore round ore hearts); felling, digging, clearing under buildings and roads, regrowth |
| `src/sim/stores.ts` | M5: storage caps (keep + storehouses), adding to and taking from the shared stock, nearest store |
| `src/sim/economy.ts` | M5: settling, dawn upkeep (food, firewood, tax, hunger, leaving), job assignment, the villager brain (work, build, haul, firewood); `finishAll` for scripted towns (read by range) |
| `src/sim/bot.ts` | M5: the bot mayor (`botCommands`, every `BOT_EVERY` ticks) for the year runner and `botTown` |
| `src/sim/forester.ts` | 6e: the forester's planting rules (`plantCircle`, `forestGround`, `plantProblem`, `pickPlantTile`, the cap via `standingIn`); planted trees are tree nodes with `i = -1` (`plantTree`, `plantSpot`, `treePos` in `nodes.ts`) |
| `src/sim/walls.ts` | 7c: wall grades (palisade 0, stone 1) and `maxHp`, the upgrade (`upgradeProblem`, `upgrade`), gates open and shut (`stepGates` by raider distance, `setGateHold`, `setOpen` bumps `gridRev`, `isOpenGate`), `wallSteps` (a wall drag across roads leaves gates, a stone drag upgrades palisades), `roadGateTiles` (where a road drag will leave gates) |
| `src/ui/gatePanel.ts`, `src/render/wallRuns.ts` | 7c: the gate panel (hold open, hold shut, by itself); walls drawn as straight runs (`wallPieces`: chains of wall tiles straightened within `BEND` tiles, laid with 1 m spans stretched to fit, piers at ends, junctions and sharp turns; pure, used by `townView`, the build ghost and `wall-preview`); round 3 `towerLook` (model and turn): a tower alone is a fire lookout, among palisades a log watchtower, by stone the square stone tower (round 4, turned 45° on diagonal runs) |
| `test/walls.test.ts`, `tools/wall-preview.ts` | 7c: turning, wall kinds, upgrades, gates, road-makes-gate, no gaps at any angle; software renders into `milestones/7c-shots/` |
| `test/forester.test.ts`, `test/forestView.test.ts`, `tools/forester-preview.ts` | 6e: planting tests; the forest draws saplings, planted trees and stumps (no browser); software renders of the lodge and a planting town into `milestones/6e-shots/` |
| `src/render/carts.ts` | M5: render-only handcarts behind villagers carrying 8 or more |
| `tools/year-runner.ts` | M5: bot towns over seeds and years, raids off; writes `milestones/5-economy/curves.json` and `.svg` |
| `test/economy.test.ts` | M5 economy tests |
| `src/sim/raids.ts` | The raid schedule; M6 frontier raids (a frontier region's outpost or the keep; `stepRaids` sends them home when it falls); legacy edge raids (territory off) at the old 64-tile box (`OLD_OFFSET`, 160 at 384); 6c bands spread only on wild tiles |
| `src/sim/valley.ts` | 6c: a thin alias over `landgen.ts` (`Valley = Land`, `valleyFor = landFor(seed, GRID)`, `isWildEdge` = the `WILD` flag) |
| `src/sim/territory.ts` | M6: claims, outposts (`landProblem`, `onPlaced`/`onFinished`/`onRemoved`), the frontier rule, camps and bandits (`spawnCamps`, `clearCamp`, `banditBrain`, `banditChase`, `banditsWake`); 6c: start land and its outposts (`startRegions`, `startOutpostSpot`), fog (`revealAround`, `revealWalkers`), ground rules (`groundProblem`), `townChecks` |
| `src/render/territoryView.ts` | M6: region border ribbons (red frontier, faint gold between yours, faint pale between the rest); camps are drawn by `townView.ts` |
| `src/sim/landgen.ts` | 6b: the land generator (the game's valley since 6c): plan in a canonical frame, mountains, heights, rivers and fords, tile flags, turned and mirrored by the seed; `landFor`, `walkable`, `buildable` |
| `src/sim/landRegions.ts` | 6b: regions cut along the land (sites, weighted flood, merges), kinds, the land's lean, woods/rocks previews, fords per border, the start pair and next claim, camps |
| `src/sim/landChecks.ts`, `test/land.test.ts` | 6b: the land's checks (regions, reachability, rivers, fords, vale, safe back, start, a river you can defend) and their tests |
| `tools/land-render.ts` | 6b: top-down PNG of a land (legend at the top) and `map-render --land` |
| `tools/map-render.ts`, `tools/png.ts` | M6/6c: top-down town-on-the-land PNGs and checks; a small PNG writer |
| `test/territory.test.ts` | M6/6c tests (land and town checks over seeds, nodes, start land, fog, ground rules, fords and banks, test towns ignore the land, claims, frontier, camps, raids) |
| `src/sim/army.ts` | M7: squads (recruit, formation slots, orders, resize, disband), the squad brain (march, hold, charge and flank, walls, gate, camp, break and rally, archers screen and shy), the soldier brain, raiders vs soldiers (~970 lines: read by range) |
| `src/ui/armyPanel.ts` | M7: the army panel (raise squads, squad cards, orders, men, disband) |
| `src/render/squadMarks.ts` | M7: render-only squad banners, the chosen squad's ring and goal, the order cursor |
| `tools/squad-check.ts`, `tools/army-render.ts` | M7: headless squad fights over seeds; top-down frame strips |
| `test/army.test.ts` | M7 army tests (recruit, formation, orders, morale, archers, flank, towers, disband, upkeep, v6 → v7, determinism) |
| `src/sim/clock.ts`, `grid.ts`, `rng.ts`, `hash.ts` | Time of day and season; tile helpers; seeded random; state hash |
| `src/sim/town.ts` | The scripted test town, and M2's siege layouts (closed, gap, double ring), for tests and tools |
| `src/main.ts` | Wires sim, loop, renderer, camera, build tool, HUD; the dev hook |
| `src/render/scene.ts` | Renderer (ACES), sun and moon, sky dome and haze by the clock, valley floor, terrain and forest by season, build grid lines |
| `src/render/townView.ts`, `unitView.ts` | Buildings (one InstancedMesh per city model, standing on stone footings over the land: house variants and turns (7c: from `Building.turn`), walls as straight runs from `wallRuns.ts` (7c; palisade or stone by grade), gate turned to its run and drawn open or shut, night lanterns) and units as InstancedMeshes; villagers and raiders as animated crowds, render-only `extras` (knights); units interpolated between ticks |
| `src/render/crowd.ts` | Reads baked character files (4c: fetches each shared frames file once, one bone texture per frames file); GPU skinning from a bone texture per instance (clip + start time in one vec4); 4b: per-vertex tint slots × a per-instance `tints` vec4 (cloth A/B, hair, skin) and crest uniforms |
| `src/render/castLooks.ts`, `crest.ts` | 4b: which body each unit id draws (`bodyFor`, weights per role), its tints (`tintFor`) and size (`BODY_SCALE`), torch bodies; the crest colours (`setCrest`) |
| `src/render/props.ts` | Parts-as-data geometry (box, cyl with taper, cone, roof, ico blob), built low-poly or as voxels |
| `src/render/city/kit.ts`, `buildings.ts` | The city kit: palette, part helpers, small props (barrels, crates, fences, lantern posts); every building model (keep, wall spans and piers, timber gate (no roof since 7c round 4) and gatehouse, towers: round stone, square stone wall tower `towerWall`, log watchtower, fire lookout, 4 houses, woodcutter, quarry, M5's, M6's, M7 barracks) |
| `src/render/city/nature.ts`, `ground.ts` | Pines, oaks, stumps, rocks, grass tufts, wildflowers, ferns, bushes, far trees, snow caps; the ground texture (season grass, meadow patches, the keep's trodden square; 7c removed the painted paths) and tuft and rock placement, repainted when the season changes |
| `src/render/city/terrain.ts` | M3c: the land as pure functions of x, z (`valleyRelief`, `terrainHeight`, `forestDensity`, `rockiness`, `meadowDry`, value and eroded noise from `hash2`), `groundAt` (1 m height table), season grass palette, the terrain mesh |
| `src/render/city/forest.ts` | M3c: five tree kinds (pine, spruce, oak, birch, snag) in stands, near and far woods, valley groves, bushes, ferns and boulders; `update` clears what's under buildings, roads and worn paths (render-only); round 3: season palettes per instance (`PAL`), autumn leaf drop, winter snow meshes; 6d: tree LOD (`LodTree`, `placeTrees`, `setView` re-splits every 12 m, partial uploads) |
| `src/render/city/water.ts` | 6d: the river: a mesh over water tiles and two tiles round them, flowing two-phase ripples, foam at fords and banks, no depth writes |
| `src/render/veil.ts` | 6d: the fog of war drawn: `veil(mat)` patches a material (chains `onBeforeCompile`), `veilScene` patches the scene, `updateVeil` fades each region (1.6 s) into a blurred 384² texture |
| `tools/perf-pass.js` | 6d: Playwright snippet for the preview build: triangles, draws, GPU ms per quality, overhead and whole valley, plus a moving-camera frame-time run on High |
| `src/render/city/wind.ts` | Round 3: `sway(material, amp)` vertex-shader wind for leaves and grass; `tickWind(seconds)` once a frame |
| `src/render/look.ts`, `gpuTimer.ts` | The four looks (pixel size and colour steps each), the pixel pass (low-res linear target, filmic tone map, colour steps, depth outlines), night glow sprites; GPU timer query |
| `tools/bake-characters.ts` | The cast (parts, colour ramps, gear) and bake runner; `--only=name`, `--kaykit` |
| `tools/bake/` | `gltf.ts` (glTF/GLB, PNG, poses, clips), `crowdFile.ts` (format, shared Float16 frames files, voxelizer: not called by the bake since 4c), `quaternius.ts` (parts → bind space, weld and simplify, retarget, skin check), `gear.ts` (code-built axe, hatchet, sword, shield, helm; M7 spear and quiver), `kaykit.ts` (M3 route) |
| `tools/terrain-preview.ts` | M3c: software height-field views of the land (no browser), before/after, into `milestones/3c-terrain-preview/` |
| `tools/inspect-gltf.ts`, `tools/make-picker.ts` | Print a glTF's meshes, joints, clips; inline a shot folder's images into a self-contained `picker.html` |
| `src/game/camera.ts`, `buildTool.ts`, `keys.ts` | Overhead camera; build tools and ghosts (7c: a see-through copy of the real model, Z turns it and the turn is kept per tool, stone wall tool V, gate tool upgrades to a gatehouse, grid focus); held keys |
| `src/core/` | Fixed-tick loop, settings (incl. `quality`), storage, right-drag orbit (copied from Park Laps) |
| `src/render/motion.ts` | Round 5: render-only unit bodies: eased position, push-out from trees, props, buildings and each other (`createObstacles`), gait and playback rate from ground speed, eased facing, wall swing locked to the sim's hits |
| `src/render/nightLights.ts` | Round 5: point-light pool by quality on the nearest lanterns and torches (torches flicker), ground light pools for the rest |
| `tools/jitter-probe.ts` | Round 5: per-tick raider direction reversals and sharp turns (why they jittered) |
| `src/render/quality.ts` | Round 4: Low/Medium/High graphics levels (grass, flowers, ferns, forest floor, far trees, yard props, wind, lite crowns, shadow map); `DEFAULT_QUALITY`; 6d `treeNear` (90/130/180 m: full trees inside, far meshes beyond) |
| `src/render/city/townProps.ts` | Round 4: render-only yard props (woodpiles, gardens, laundry, wells, carts, stalls, log piles, stone blocks, hay, lantern posts) placed by hash on free tiles near buildings and roads |
| `src/ui/hud.ts`, `fps.ts` | HUD and build bar; frame-time meter |
| `src/sim/general.ts` | M4: the general (unit 0): take/let go, `generalAct` (move, facing, sword/axe swings and combos, block, stamina, bow draw), `stepBolts` (his arrows), `raiderVsGeneral` (raiders leave the wall, wind up, hit), death, respawn, walk home |
| `src/game/firstPerson.ts` | M4: pointer lock, mouse look, keys 1 2 3 Q, the per-tick `GeneralInput`, the first-person camera (eye height, shake) |
| `src/render/general/viewModel.ts` | M4: first-person arms, sword, axe, shield, bow and arrow built at runtime; poses as keyframes (`*_REST`, `SWINGS`, `SHIELD_BLOCK`); 4d: jointed fists, shoulders, two-bone IK with elbow swivel (`elbowFor`, `elbowToward`), wrist limits (`WRIST`), edge turned into the cut; round 3: the sword arm posed shoulder → elbow → forearm turn (`SWORD_TWIST`, `SWORD_POLE`, `TWIST`) → wrist within `SWORD_WRIST` (`swordArm`, `swordFist`), the bow in the left fist and drawn with the right (`BOW_LOW_TURN` aims it at the middle at rest), the arrow model; 7b C: the shield strapped on (`SHIELD_GRIP` in the shield's space; keys are shield places, `SHIELD_KEYS`, blended by slerp; `strapArm` solves the arm from the shield, turning it about the bar only when the elbow can't reach, `vm.shield`); layer 1, drawn after a depth reset in the pixel pass (~910 lines: read by range) |
| `src/render/general/blood.ts` | M4: render-only blood drops and ground splats, found from raider hp drops while the general is out |
| `src/ui/generalHud.ts` | M4: crosshair, draw bar, health and stamina, weapon slots, hurt edge, block flash; the overhead "F · Take the general" button |
| `tools/bake/generalBody.ts` | M4: the general's code-built armour, tabard, cloak and great helm, one rigid piece per UE bone |
| `tools/bake/bodyKit.ts`, `castBodies.ts` | 4b: the shared body kit (`Body`: hands curled round the grip, heads, hair, beards, torso, skirts, cloak, mantle, hood; core capsules for the clearance check) and the 11 crowd bodies built from it (reaver, brute, scout, chief, knight, sergeant, captain, man, woman, old, girl) |
| `tools/cast-check.ts` | 4b: grips (wraps, points inside handles), open edges, torch tilt, clearance against the body's core capsules per clip, held gear through other gear (`cross`); `--verbose` |
| `src/dev/catalog.ts`, `test/catalog.test.ts` | 7b: every model, one entry each (buildings, yard props, nature, gear, people, the general's weapon sets); the test fails when a new model is missing. No DOM, no Node modules |
| `viewer.html`, `src/dev/viewer.ts` | 7b: the asset viewer (replaced `cast.html`); dev only, not in the build; `viewer.html` loads `viewer.ts` or `socketTab.ts` by `?tab=` |
| `src/dev/socketTab.ts` | 7b B4: the socket viewer page (shield keys by gizmo; crowd offsets typed, saved and baked) |
| `src/dev/holdChecks.ts` | 7b B3: the first-person hold checks (`frameProblems`: crossing pairs, wrists, forearm turn, near plane), shared by `test/viewModel.test.ts` and the page; 7b C `strapProblems` (the forearm along the board and the strap line, touching it; out of reach fails), `swungRound` (move a shield key keeping it in reach) |
| `src/data/sockets.json`, `sockets.ts`, `socketCheck.ts` | 7b B1: held things' places (`fp` in camera space per pose, `crowd` per person and item in the bone's space); the live store (`sockets()`, `setSockets`, `fpPlace`, `crowdPlace`); the file's checks (no JSON import, so Vite doesn't restart). Empty = today's code; read by `viewModel.ts` (`shieldKey`) and `tools/bake/quaternius.ts` (`moveGear`) |
| `tools/vite/socketSink.ts`, `test/sockets.test.ts`, `test/socketSink.test.ts` | 7b B2: the dev server's save address (checked, atomic write, one bake at a time, no reload); the socket tests |
| `tools/asset-shot.ts`, `test/assetShot.test.ts` | 7b: model checks (`partChecks`) and picture sheets from weapon-preview's software renderer; gear is built alone from the skeleton here (Node only) |
| `tools/weapon-preview.ts` | Weapons rework: software renders (no browser) of the first-person arms and fists and the baked general bodies to PNG |
| `tools/bow-probe.ts` | Round 3c: the bow fist's and the arrow's place in the first-person view at rest, half and full draw (arrow yaw, pitch, miss from the crosshair); `probe(draw)` is used by `test/viewModel.test.ts` |
| `test/viewModel.test.ts` | Weapons rework: bow in the left hand (drawn with the right), shield with the sword only, fists clear of their handles; every 0.1 tick of every stroke, guard and draw: no clipping, wrists (the sword hand inside `SWORD_WRIST`) and forearm turn in limits, nothing cut by the near plane in view, the edge leading the cut; the sword: no snaps, the strike in view |
| `test/sim.test.ts` | All sim tests, including the purity scan (~640 lines: read by range; M4 tests from `// ---- M4`) |
| `test/terrain.test.ts` | M3c terrain: gentle valley relief, edge band, far heights, purity, groves clear of the keep |
| `tools/headless-raid.ts` | Headless raid runner over seeds |
| `tools/siege-check.ts` | M2 siege check: layouts, rams, rebuild timing |

# Compact instructions
When compacting, keep: the current milestone number and its notes file path, the files being changed, test and check-tool status with numbers, open decisions and the owner's answers in their own words, and what's left. Re-read the milestone notes file after compacting.
