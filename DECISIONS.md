# Decisions

One heading per decision: what was decided and why, including what was dropped. Newest at the bottom.

## 2026-12-13 · Core fun: siege on the walls plus conquering land
The owner picked two answers: "the siege hits my walls" and "conquering other lands". Version 1 serves both. Sieges test the town you built, and claiming regions gives the conquest feel. A full Conquest mode (attacking rival towns) is later. It's postponed, not dropped.

## 2026-12-13 · Siege mode first, Conquest mode later
Each part (city builder, tower defense, army, first-person action, conquest) could be a whole game. Version 1 is one mode, Siege. Conquest gets its own planning session after version 1.

## 2026-12-13 · Concept A: one town in a ring of regions
Picked over B (several walled villages, defending many fronts) and C (one long valley with a single front). A gives a clear centre (the keep), outward growth and a shifting frontier.

## 2026-12-13 · The frontier rule: raids only hit frontier regions
The owner's own rule: "once you grow territory if something is in the backline you don't have to worry about raids". A claimed region is frontier if it borders unclaimed land or the wild. Raids target frontier regions only, so claimed land behind the frontier is safe.

## 2026-12-13 · Territory grows by claiming regions
Clear a region's bandit camp (if it has one), then build an outpost. Picked over territory spreading in a circle around buildings and over conquering camps only.

## 2026-12-13 · Time: seasons, plus raids by day as well as night
Seasons: build and farm in spring and summer; raids mostly in autumn; a siege each winter. Real-time and pausable. The owner added mid-planning: "they should also be able to raid in the day". So there is a day/night cycle, and raids can come at either time. Suggestion, not decided: day raids are spotted further out, night raids show only as torches.

## 2026-12-13 · Long saved towns
A town lasts several hours over many sittings, with autosave. Win by surviving the Great Siege; lose if the keep falls. Short runs and endless mode were dropped.

## 2026-12-13 · Squads with orders, not individual units
Squads of 10–20 get move, hold, charge, man walls and guard gate orders. Rally-flag control and full RTS unit control were dropped.

## 2026-12-13 · The general: switch in during sieges; sword or axe with shield, plus a bow
The owner wants "sword axe and shield but also bow with swap". It's a drop-in during sieges and raids, not always on. Melee is the riskiest feel in the game, so M4 is a spike for it. The general is an ordinary sim unit driven by player inputs.

## 2026-12-13 · Walls breach by section
Walls are segments and gates with health. Rams hit gates, ladders and siege towers climb, catapults break segments, and you repair between fights. Fully destructible walls were dropped for v1 (cost and performance).

## 2026-12-13 · Mood: cozy, then tense

## 2026-12-13 · Art style not decided; the owner leans pixelated
The owner: "i think pixilated but im really not sure". M3 renders 2–3 looks of the same scene and the owner picks from screenshots. A low-resolution pixel render also saves GPU on the Neo's high-resolution screen.

## 2026-12-13 · Target: MacBook Neo, not Chromebooks
The school is getting MacBook Neos ("soon"): A18 Pro, 5-core GPU, 8 GB, 2408×1506 screen. That breaks the user's Chromebook default and allows bigger battles. Until they arrive, the stand-in is the production build on the PC at 4× CPU slowdown, 1280×800 at pixel ratio 2. Open question for M3: will the school Macs use Safari or managed Chrome? Every other default stays: browser, TypeScript, Vite, Three.js, assets bundled, Firebase Hosting, synthesized sound.

## 2026-12-13 · Crowd pathing: flow fields, not Saltline's nav grid
Saltline's `src/sim/nav.js` paths one FPS player hull at a time. Hundreds of attackers need shared flow fields (cost → integration → direction per tile). Walls count as costly-but-passable, and the field is rebuilt when a segment breaks. Proven in the M2 spike.

## 2026-12-13 · Working name: Lanternfall
Picked from: Marchhold, Hearthwall, Frontier Keep, Emberwatch, Thornmarch, Harrowkeep, Lanternfall.

## 2026-12-13 · ☁ milestones go to Duet
The owner has free Duet credits. Duet runs Claude Code with the owner's skills and returns a GitHub branch and PR. Milestones are flagged ☁ cloud, ☁ build / 🖥 check, or 🖥 PC only (rules in `game-design` `workflow.md` section 3a). The PC session writes each ☁ milestone's notes, answers its questions, reviews and merges its PR.

## 2026-12-13 · M1 controls and grid: 30 Hz tick, 2 m square tiles, drag-line walls, WASD + right-drag camera
Answered at the start of Milestone 1. Tick: the owner said "30hz unless the computer can handle more". A deterministic sim needs one fixed rate on every machine, so it's 30 Hz now and M3/M4 raise it if the Neo stand-in has headroom. Dropped: hex tiles, free placement, one-segment-at-a-time walls, edge-scroll camera.

## 2026-12-13 · M2 siege pathing: weak spots, a test ram, crowd spreading
The owner's picks: raiders cost a wall by its current hp (fields rebuilt at most every 0.5 s), so damaged sections draw the band; M2 includes a greybox ram that targets gates only, to prove that rule before M8; raiders push apart (spatial hash) so a band spreads along a wall.

## 2026-12-13 · M2 build choices (Duet): costed hp in the state, a breach-spread rule, collision for attackers
- **The hp that paths see lives in the state.** Each building has `pathHp`, copied from `hp` every 0.5 s of sim time (on ticks that are a multiple of 15), and `pathRev` counts the copies. Keeping it in the cache instead would have made a saved and reloaded town path differently for up to 0.5 s. A breach (a building gone, `gridRev`) rebuilds the fields at once. This bumps the save to version 2, with `src/sim/migrate.ts` and a test.
- **Breach spread.** A raider standing at a wall hits it if breaking through there costs at most 6 tiles of walking more than the band's best way in (`BREACH_SPREAD`). With crowding, that's what makes a band work a stretch of wall. It only matters at walls, since anywhere else going round is far cheaper than breaking through. Dropped: one queue at a single segment (that's what M1 did).
- **The test ram** goes through open ground and gates only, hits gates only, and stops beside the keep without hitting it. With no gate it waits outside. It takes a gap if that's a shorter way in than breaking a gate (about 7 tiles of walking). Towers shoot it, and it counts toward the raid.
- **Attackers can't step onto a building's tile.** They slide along walls one axis at a time. Villagers still walk into the keep, their workplace and gates.

## 2026-12-13 · M3 crowds: baked GPU skinning, KayKit characters, 500-unit budget
Owner's answers: build all three looks (pixel at two sizes), use KayKit Adventurers (CC0), browser unknown so measure Chrome, shots by day and night. Characters are baked offline (`tools/bake-characters.ts`) into a bone-matrix texture and skinned on the GPU, one InstancedMesh per character type, so the CPU cost per unit is one matrix write (2.3 ms of JS at 2,000 units on the stand-in). No AnimationMixer per unit. Voxel figures are voxelized from the same bake and ride the same bones. GPU time is measured with a timer query because the PC's 170 Hz screen pins frame time. Budget: 500 animated units on screen in any look, ~1,000 in the pixel looks, until a real Neo says otherwise.

## 2026-12-13 · Look: pixelated, fine pixels; raiders darker and less cartoon
After M3's screenshots the owner chose "pixilated fine, but i would prefer differnt raider models. Darker, less cartoon". The game draws in the `pixel-fine` look by default. The KayKit barbarian (chibi proportions, a bear-hood hat) is to be replaced for raiders.

## 2026-12-13 · M3b cast and city: Quaternius characters, code-built gear, a code-built city
Owner's instruction: "Download the necissary stuff yourself. Build the city itself in 3js and don't rule out doing that for other peices". Answers: rebuild **every building**; also code-build **weapons and shields, trees and forest, town props, ground**; raiders are **hooded reavers**; city mood **cozy inside, grim walls**.
- **Characters:** Quaternius base characters and fantasy outfits on the Universal Animation Library (all CC0, shared UE skeleton), baked into M3's crowd format. Clips are retargeted as rotations only plus pelvis height × 1.035 (rest rotations match, rest translations differ by up to 5 cm). Texture colours are reclassified by hue and remapped to per-character ramps, so one outfit serves both raider (near-black, oxblood) and knight (blue tabard, steel). The free outfit pack has no armour, so the knight's helm, sword and shield are code-built in bind space on the hand and forearm bones; so are the raider's axe and the villager's hatchet. Each character is about 3,900 triangles, 30% fewer than KayKit's, and the crowd costs less on the GPU than in M3.
- **City:** every building is parts-as-data in `src/render/city/` (no downloaded models), one InstancedMesh per model. Houses pick one of three variants and a quarter turn from their id, walls are a post plus an arm toward each wall, gate or tower neighbour, and a gate turns to its wall run. Palette: warm plaster, timber, thatch and red tile for homes; cold grey stone and slate for the keep, walls and towers.
- **Ground and forest:** the ground texture (4 texels a tile) carries the season's grass and dirt paths worn from every home, work site and gate to the keep's door, plus a road out of each gate. Pines, oaks (bare in winter) and stumps outside the valley; tufts and rocks kept off buildings and paths. Tufts have up-facing normals and write no depth, so the pixel looks don't outline them into speckle. Everything is render-only and hash-placed, so the sim and its hashes are untouched.
- **Night lift:** the night ambient light went from 0.85 to 1.05, cooler and a little brighter (from QA: dark walls and dark cloaks went fully black).

## 2026-12-14 · M3c (Duet): filmic light, eroded hills, woods by density, a baked torch-bearer
Owner's asks: "slightly less pixilated", "fix the torches in hand thing", "enviroment to be more realistic like manner lords", and on the build: "Make the new terrain much more realisitc".
- **Pixels:** pixel-fine 2 CSS px and 20 colour steps (per-look `steps`). Chunky pixel unchanged.
- **Light:** ACES filmic at exposure 0.9, fitted so mid-tones (0.1–0.4 linear) come out about as before and highlights roll off. The curve darkens the deepest tones, so night hemisphere and moon went up rather than touching silhouettes.
- **Terrain:** derivative-damped ("eroded") fractal noise instead of plain fBm plus ridged noise: the first try (plain fBm and ridged noise) looked crinkled from above; the eroded noise gives smooth slopes, broad valleys and sharper crests. Relief grows with distance so the town's surroundings are gentle and the skyline has ridges. All pure functions of x, z on `hash2`, shared by the mesh, tree placement, ground colour and the camera clamp.
- **Woods:** two tiers: near full models with shadows, far one-mesh trees without, so 2,000 trees cost about the same shadow pass as M3b's 760.
- **Torch:** a baked `raider-torch` variant with the left arm pinned, as planned on the PC. The bake needs the Quaternius packs, which the cloud can't fetch, so the renderer falls back to M3b's loose torch box until `raider-torch.bin` exists.


## 2026-12-14 · M3c round 2 (Duet): relief without a sim height map, roads in the sim, clearing in the renderer
Owner's asks: no flat build plate, trees cleared as the town grows, roads, hills and valleys, groves, plains, rock areas, several tree kinds; villagers prefer roads. Workers, resource nodes, storehouses and carts went to M5 (and node placement to M6).
- **Relief is render-only.** The valley rolls by a few metres but the sim grid stays flat, so flow fields, raid results and saves don't change. Slopes are kept gentle (max 0.32 per m) so anything can be built anywhere; buildings stand at the highest ground under them on a stone footing. A sim height map (slope costs, height advantage for archers) can come later if the design wants it.
- **Roads are sim state** (save v3), because pathing and speed depend on them. They're free and block nobody; villagers cost a road step at 3 against 10, so they detour onto roads. Raiders ignore them, so raid balance is untouched.
- **Clearing is render-only for now**: trees aren't sim objects until M5's resource nodes, so the cleared set lives in the renderer and resets on reload. M5 moves trees into the sim and clearing with them.


## 2026-12-14 · M3c round 3 (Duet): seasons by instance colour, wind in the vertex shader
Owner's asks: better houses and walls, trees that change with the seasons, and more detailed trees and grass ("think Manor Lords").
- **Season colours are per instance**, not per material: each crown, bush and fern picks a colour from a weighted season palette by a hash of where it stands, so a wood turns patchily in autumn instead of all at once. Autumn's early-bare crowns are shrunk to nothing rather than coloured, and snow is a second mesh that copies the conifer crowns' matrices in winter, so no geometry is rebuilt on a season change.
- **Wind is a vertex shader patch** (`wind.ts`): a shared time uniform, a phase from each instance's position, sway growing with height. No CPU per frame, no change to instancing. Shadows don't sway.
- **Detail went where the camera is:** layered crowns, grass clumps, flowers and ferns in drifts, wall piers at corners, more house parts. The far woods stay one-mesh trees. The new triangles are listed in `milestones/3c-polish.md` with the order to cut them if the Neo bench is over budget.

## 2026-12-14 · M3c round 4 (Duet): one quality setting, yard props from a hash
Owner's asks: a quality setting, more detail in the town, dead logs in the forest.
- **One Low/Medium/High setting, not many sliders.** Each level is a small table (`quality.ts`) of counts and switches that the renderer applies by changing instance counts and visibility, so switching costs no rebuild except the oak and birch crowns at Low. Medium is the default until the Neo bench says High is safe.
- **Yard props are render-only and come from a hash of each building's tile**, placed on free tiles nearest the building. They never touch the sim, so rules, saves and raid hashes are unchanged, and they move aside when a building or road takes their tile.
- **Forest floor uses the same stands and clearing as bushes**, so it costs four instanced meshes and nothing per frame.

## 2026-12-13 · M4: the general is a sim unit; feel lives in the renderer
Owner's answers: a look of his own, built with three.js; simple melee plus stamina, with blood; letting go walks him back to the keep; M3c's speed test and a first-person look as part of M4.
- **He is unit 0 of kind `'general'`, and taking or letting go of him is a command.** Dropping in changes the sim (he walks out; letting go walks him home), so it belongs in the command log. Switching the camera sends nothing, so a replay with and without view switches gives the same hash (tested).
- **No trig in the sim:** facing arrives as a direction rounded to 1e-4, and arcs and the block cone are cosines, so replays match across browsers.
- **Raiders reuse their spare `timer` field** (above 0 winding up, below 0 staggered), so the unit shape and every old save stay the same apart from the new `bolts` and `general` keys (save v4).
- **Feel is render-only:** blood, hit-stop, camera kick and the hurt edge are found from hp drops and tick stamps on `state.general`, never written back.
- **The body is built in code and baked like the cast:** each primitive rides one bone of the UE skeleton, so the UAL clips animate him with the same GPU skinning as the crowd. No new download.
- **The first-person arms draw in the same pixel pass** as the world, after a depth reset on their own layer, so they match the look and never clip into walls.
- **A swing needs its whole stamina cost.** Allowing any stamina above 0 made a tired general nearly as fast as a fresh one.
- **Shaded faces get more fill** (hemisphere ground 0x968760, day 1.3): at eye level the inside of the walls read black under the filmic curve. Night is unchanged.

## 2026-12-14: Unit motion and night light are render-only (M3c round 5)
- Drawn units carry a small offset that keeps them out of trees, props, buildings and each other, eased back to the sim's spot; gait, rate and facing come from the drawn speed. The sim, its hashes and its balance stay as they are; the real crowding and tactics are M7/M8's.
- Night light is a fixed pool of point lights by quality (0/6/12) on the sources nearest the camera, plus ground pools for the rest, kept in the scene at zero by day so shaders never recompile.

## 2026-12-14: M5 economy (Duet): shared stores, sim trees from the land, render-only carts
- **The land's pure functions moved into the sim** (`src/sim/land.ts`), so the sim places trees and stone where the renderer draws groves and rocky patches; tree node `i` is forest placement `i`, so the drawn tree and the sim's tree are the same one.
- **One shared stock with caps** (keep 300, +200 per storehouse) rather than goods held per building: simple to read in the HUD, and storehouses still matter as room and as nearer drop-off points.
- **Builders and a free-hands reserve:** sites are inert until built, and 2 villagers stay off jobs by default so a town never stalls with every hand at a farm.
- **Carts are drawn, not simulated:** a villager carrying 8 or more pulls a cart. No new unit kind or save field; raiders can't target carts yet.
- **Raid balance kept as it was:** the test and siege towns clear deposits in their rings and finish all buildings, and node placement draws no `s.rng`, so every raid seed plays out the same as before.

## 2026-12-14 · 4c (Duet): one set of character files, shared Float16 frames, higher carry
The owner's answers to 4b's open questions.
- **The voxel look draws the low-poly people** ("too voxeled"): 5 cm cubes couldn't show handles or poses in a moving crowd. Only the world (buildings, trees, ground) stays voxel. The `-voxel.bin` files are gone (about 6.3 MB); `voxelize()` stays in `crowdFile.ts` for later.
- **Weapons carried 30° below level (raiders, knights) and 40° (villagers)**, not 45°/50°: 45° read as dangling. Raising the weapon turned the fist's knuckles about 1.2 cm into the thigh in idle, so in idle the right upper arm turns 4° out (the fist hangs ~1.3 cm further from the thigh). The general is unchanged.
- **Bone frames in shared files:** every crowd file repeated 286 KB of frames, but most characters share them (same skeleton, clips and carry). Each unique block is written once as `frames-<hash>.bin`, and the header names it. 5 unique blocks for 16 characters.
- **Frames stored as Float16:** halves each frames file. Worst vertex movement against Float32 is 1.6 mm over every frame of every character, below a pixel at any zoom the game uses. WebGL2 samples RGBA16F with `texelFetch`, so the shader is unchanged. `--float` bakes Float32 if a device ever needs it.
- **Only reavers and scouts carry torches** (the bodies baked with one); a brute or chief keeps his own body at night and carries none, instead of turning into a reaver. Torch-bearers drop from about 33% to about 23% of raiders.

## 2026-12-14 · M6: regions and territory (built on the PC, the owner's call)
The plan marked M6 ☁ for Duet; the owner chose "Build M6 Regions here". Answers to the question round, all the recommended ones: a mountain back (ridge on the north with one pass), a 256 m valley (128×128), camps cleared by the general or a command, frontier raids with the old checks kept.
- **The valley is a pure function of the seed, not saved.** `src/sim/valley.ts` builds it (warped Voronoi with only +, −, ×, / and floor, so every browser agrees) and caches it; the save holds only each region's small record (claimed, outpost, camp). The land's lean (woods, rocks) per region is a blurred bias the sim's land functions and the renderer both read, so the renderer rebuilds its land when the town's seed changes.
- **The ridge wraps down the west and east edges** and one outer site is pinned north-north-west, or the north corners touched the wild and no region was ever safe; 40/40 seeds now have a back region.
- **Outposts claim** (a building, finished like any other); losing one loses its region. Other buildings and walls only on claimed land.
- **Bandits are raiders with `camp` set:** no new unit kind. They wake when the general comes within 18 m of their fire and chase him to their leash; otherwise they stand by the fire. `clearCamp` serves the bot, tests and the dev hook until M7's squads.
- **Frontier raids target a region's outpost (the keep in the keep's region)** on a per-goal raider field; when it falls the band walks back out. Scripted test and siege towns keep the old edge raids behind `territory: false`, offset 32 tiles into the middle of the bigger grid, so `headless-raid` and `siege-check` stay comparable.
- **v5 → v6 moves an old town 32 tiles in** and claims every region it has a building in; trees come from the new land, its stone and ore move with it.
- **No trees or rocks on a camp's ground** (4 tiles round its heart), in the sim and the renderer alike.
- **Knolls lowered 3.0 → 2.0** (`valleyRelief`): the bigger valley met steeper ground (0.51 slope, 1.9 m footings) at 3.0.


## 2026-12-14 · M7 (Duet): squads from villagers, slots round a banner, tactics in the squad brain
- **Soldiers are villagers who take kit from the stores** (spear: 1 weapons; sword: 1 weapons + 1 iron; archer: 1 weapons + 2 wood). No armour good; iron stands for mail. Recruiting never takes the free-hands reserve, and disbanding gives the men and the kit back.
- **A squad is a banner plus slots.** The banner walks the soldiers' flow field and waits for stragglers; each man walks to his slot (rank and file round the banner, facing the squad's front). Formations stand at least six abreast. This keeps the per-man brain small: go to the slot, or fight what's in reach.
- **Tactics live in the squad, not the men:** front rank fights, rear ranks fill gaps; archers screen 6 m behind the nearest melee squad and step back from raiders within 5 m; a charge at a band another squad already holds goes round the end of that line to the band's side; a squad that loses half the men it started the fight with breaks to the keep and rallies after 10 s.
- **Every soldier walks at 2.1 m/s**, so a mixed army keeps together; types differ in hp, damage, reach, ranks and spacing.
- **Raiders fight soldiers within 4 m** and otherwise keep at the walls; towers never shoot soldiers. Spears and swords on wall duty reach 1 m over the wall, so manning a wall isn't just standing behind it.
- **Raid and economy balance unchanged:** no soldiers in the test, siege or bot towns, so `headless-raid`, `siege-check` and `year-runner` play out the same; only the hashes moved, from v7's new keys.

## 2026-12-14 · Re-plan after M6: a bigger valley, land first, fog of war (6b–6d)
Owner, after M6: "the regions themselves are far too small and you start out with a too small starting area and the map itself is too small." Answers to the question round: **768 m valley, about 16 regions** (384×384 tiles; regions about 180 m across; days stay 150 s); **start with the keep's region plus 2 neighbours claimed**; **fog of war hides what you haven't explored** (revealed when it borders your land or the general walks in; stays revealed); generation: "land first, region follows it. Include rivers and mountains. Split this into multiple sessions if this is going to be too big."
- **Split in three:** 6b the generator and map tool (sim only, the game untouched), 6c the rules and saves on the new land, 6d its look. Too much for one session: a 9× grid, rivers, mountains, fog, a save bump and a renderer change.
- **The sim owns the height** from 6b on (reverses M3c round 2's "relief without a sim height map"): rivers and mountains change paths and building, so the drawn land must be the sim's.
- **The keep stays at `GRID/2`** in a guaranteed flat, dry vale; the river is a seeded path with explicit fords, not a water simulation; regions are cut by a weighted flood so borders sit on ridges and rivers.
- **Starting neighbours get free outposts** (answers M6's open question for them: a claimed region with no outpost could never be lost).
- **No optimizing** (owner: "I will do a pass for that at the end"), but each milestone writes down field-rebuild, tick and tree-count costs for M13.

## 2026-12-14 · 6b: the land generator (random layouts, a river you can defend)
Question round: the owner turned down the three fixed sketches: "random and procedural. Where there is a river you can defend." The rest were the recommended answers: one river, sometimes a tributary; mountain cores blocked, foothills walkable but unbuildable when steep; 3–5 fords a river; any shared border counts as neighbours.
- **Random layout, one rule:** every seed plans in a canonical frame (back mountains north, the river guarding the south) and is turned and mirrored 8 ways; it picks rim depth, how far the mountains wrap down each flank, the pass, 1–3 inland massifs, and one of two river families: "across" (rising in a massif on one flank, crossing in front of the keep) or "bend" (down a flank from the back mountains, then across the front). A tributary on about half the seeds.
- **"A river you can defend" is a check:** with fords blocked, the main river must cut at least 35% of the wild edge off from the keep (40 seeds: 56–98%), and touch the start land or a region beside it. The spring sits inside a mountain core so it can't be walked round.
- **Fords: 3–5 kept, "one per border" dropped:** the main river borders 5–11 region pairs (median 7; 36 of 40 seeds have more than 5); the longest borders get a ford each, 30+ tiles apart, up to 5. `LAND.fordEveryBorder` switches to one ford on every border (5–11 fords); both modes pass all 40 seeds. **Owner's pick: max 5, far borders share.** Also at the end of 6b: the PNGs approved as they are; trees thinned to about 10,000 in 6c (today's density would give 17,800).
- **Mountain cores belong to no region** (255); foothills belong to regions. The wild edge is every walkable map-edge tile.
- **Pure arithmetic only** in the three land modules (no trig, exp, hypot, pow, sqrt or `**`, enforced by a test), so every browser builds the same land. Each feature draws its own salts.
- **Built beside the old valley:** the game still runs on `valley.ts` at 128 tiles; raid hashes and the siege check are unchanged. 6c switches.

## 2026-12-14 · 6c: the game moves onto the land (built on the PC, the owner's call)
- **Old saves start a new town for now.** Owner: "Don't worry about it, no one has played yet. Make that rule for a while." SIM_VERSION 7 → 8 (M7 took 7); `migrate` refuses anything older with a clear message and the browser starts a new town. The old v1–v7 steps went with the 128-tile valley. Back to real migrations once people play.
- **Test and siege towns ignore the land** (owner's pick): `territory: false` towns get no water or mountain rules, so `headless-raid` and `siege-check` compare with every earlier milestone.
- **Woods start 12–34 tiles from the keep** (`LAND.woodsFrom`; 6b cleared the vale out to 28–54): at 6b's clearing, bot towns ran out of wood (3 of 6 seeds hungry over 3 years). Only the woods preview moved, not the layouts.
- **Two stone outcrops in the keep's region** (`NODES.homeStone`, 30–44 tiles out): the land's own rock lay 63–92 tiles from the keep, so towns built no quarry and got no stone. M6 had stone within 36.
- **Trees: a hashed spot kept with chance woods² × 0.75, 10,000 tries kept at most** (owner: about 10,000). The renderer draws the same trees from the same `keptTree`.
- **`BOT_REACH` 36 → 60 tiles** for regions 3× wider (180 m): 50 passed 4 of 6 seeds, 70 passed 5 of 6, and 90 was slow.
- **Fords carry roads; water and mountain cores don't.** Every unit stops at a bank and at a core; a unit already standing on one may walk off (so nothing is stuck after a rule change).
- **Fog lifts by region:** claimed land and its neighbours, plus any region the general or a squad banner enters. Raids may start in fog. The bot only claims what it can see.
- **Villager and tile field cache capped at 32** (was 96): a 384² field is about 3 MB.
- **The bot raises a woodcutter per twelve villagers** (was two at most): its woods are a 100 m haul from the keep on the big land, and two couldn't keep a 40-villager town in firewood.
- **Flow fields search only as far as the unit that asks** (`FlowField.limit`): a full 384² search on every villager trip made big bot towns 5–10× slower. Exact, not approximate: Dijkstra's settled tiles don't depend on where it stops, and units only read tiles within the limit (tested; raid and bot-town hashes unchanged). Chosen over a smaller search window or spreading a rebuild over ticks, which would change paths.
- **The bot's reach limits town buildings only:** outposts, mines and quarries go wherever the region and its deposits are. With the 60-tile limit on everything, no bot town reached ore on the big land.
- **Fields keep only the window they searched** (and villager fields share one cost layer), so the cache can hold 192 instead of 32: a big town walks to ~150 places and rebuilt fields every tick at 32 (71-minute year run). Exact: windowed and full fields give the same bot-town hashes.

## 2026-12-14 · 6d: the land's look
- **Owner's picks at the start:** the camera zooms out to the whole valley; fog drawn as a dark veil; all 10,000 trees kept at every quality, full near and cheap far; a flowing river with foam at the fords.
- **One source of height:** inside the valley the renderer reads the sim's tile heights (`landSurface`, corners = mean of the tiles round them, split on the same diagonal as the mesh), so footings, units and the floor agree. Test towns (no land) keep M3c's relief.
- **The veil is a material patch, not a mesh over the land:** every lit material darkens by a 384² texture, so trees, buildings and water sit in the fog correctly and nothing z-fights. Ground paint no longer changes with fog (no repaint on reveal).
- **Trees split near/far by the camera** (`treeNear` 90/130/180 m by quality), re-split every 12 m with partial uploads; grass placed in a 240 m window round the camera. Triangles fell about half while the valley got 9× bigger.
- **Owner's playtest fixes (side session):** mountains rise to a ridge and fall on every side; first made low and gentle ("too steep and tall"), then, on the owner's word, rocky and snowy with spires ("dramatic, like the idaho sawtooths"), highest peaks 63–112 m; smooth river shores (render only); stone as small outcrops, not every rocky tile ("ore fields way too huge"). These change the sim's land and nodes, so the year runner was rerun (20/20). Saves keep v8: the land comes from the seed and the browser has no load path yet (M10), so nothing old can disagree with it.
- **Shaded cliffs are painted paler** instead of brightening the scene's fill light, so buildings and units keep the look the owner approved in M4.

## 2026-12-16 · Re-plan: the owner's list of 42 changes
Planning session on Opus, 28 questions. Where each item went: `FEEDBACK.md`; the new order: `GAME_DESIGN.md`, Milestones.
- **Order: fixes, then siege, then town.** Anything that changes raid balance (small start, new troops, night sight) comes before M8, so M8 is balanced once; 9k re-balances after the town grows.
- **The start shrinks to one region. This reverses half of 2026-12-14** ("you start out with a too small starting area"). The valley and its regions keep their size (768 m, about 180 m each); only what you own on day 1 shrinks. Owner: "Claim only one region, make it harder to claim new regions with some prequalifying thing you need to make it just a bit slower." The gate is the main building's level (camp 1, hall 3, manor 7, keep all), plus scouting and a rising outpost cost. Turned down: population, gold charters, a garrison.
- **Camp → hall → manor → keep, upgraded in place.** Losing it at any level loses the game. First raid: a small one in the first autumn.
- **Squads stay; no single-soldier control.** "RCS drag" was read as RTS drag and confirmed: box select, right-drag a line, one dot per man. Right-drag turns the camera only when nothing is selected.
- **Four troop roles replace M7's three** (spear → pike, sword → knight, archer, new cavalry). Raider horsemen come in later years, so pikes have a job.
- **Gates existed (key 0) but the owner never found them.** Asked for: closing them in combat, roads that make gates, upgrades. For closing to matter, an open gate has to let raiders in (today none ever pass): 7c's question round settles that.
- **"Automatic roads" were the painted dirt paths** (`src/render/city/ground.ts` draws one from every building to the keep). Real roads were always hand-drawn. 7c removes the paint.
- **Walls "not connecting":** a drag at an angle steps diagonally (`lineTiles`), but walls only draw arms to their 4 straight neighbours (`DIRS` in `townView.ts`), so angled runs show gaps. Only the drawing is wrong; raiders can't squeeze through.
- **Medium economy:** about 13 goods, food as one number made of kinds. Replaces "about 6 resources". Turned down: deep chains, per-house happiness, water as a carried good, town-wide crop sliders, strong weather.
- **Weather and light are seeded sim state, because they change fights.** The "turn it off" setting changes only the drawing, never the rules (same state hash).
- **Creeks are shallow and walkable** (default): no fords or bridges, roads cross them, buildings can't stand in them. Small hills go into the sim's heights, the one source of height since 6d.
- **Scouting:** owner: "Scout post or you can use squads. Also make spoils of battle from camps and such be a thing."
- **General:** starts with sword, shield and torch; axe and bow from the smithy, separately; horse from the stable. (2026-12-21: plus a mace, a crossbow and a lance, see the end.)
- **Six original houses, one bonus each, then a crest you make.** No drawbacks or special units (balance and content cost).
- **Viewers first.** Every later milestone makes models. Held things are tuned by the owner in the socket viewer: they move the object, the arm is solved, and the checks run live (`holds.md`). First version covers the general's hands, the crowd's weapons, and riders and tools. Hats were on the list but not picked in the question round, so they wait; the file format allows any bone.
- **The horse and deer are made by us, in code** (owner: "Maybe make the deer and horse"). It matches the code-built cast, and one four-legged skeleton with different proportions covers both, and probably cow, pig and sheep. The risk is stiff legs, so the horse is a test piece the owner judges first. Fallback: CC0 Quaternius packs have a horse, cow and pig (FBX, not glTF); the search found no deer or fish.
- **Duet's work gets no PC review of its own**, to save the owner's PC usage (owner, the same day). Duet checks itself, the owner merges and plays, and the next PC milestone starts with a short look. **Fine visual work** (7c, 7e, 7i, 9h, 9j) stays online too, and Duet sends a set list of screenshots when it's done; only the troops (7h) get a short PC look check before merging. The trade: bugs only a screen shows can sit on the public site until then. Fine while no one else plays; look again before 13.

## 2026-12-19 · 6e (Duet): the forester plants tree nodes of its own
- **Planted trees are ordinary tree nodes with placement index -1**, their spot hashed inside their tile (`plantSpot`), so felling, regrowth, clearing under buildings and the woodcutter's search all work on them unchanged; `treePos(node)` is the one place that tells the two apart. `sap: true` marks a sapling, which holds no wood until its season is up, so nothing can fell it.
- **Nodes are only ever added.** A tile cleared by a building or road and planted again reuses its old node, so the list stays bounded by the land's tiles. The sim's tree lookup and the renderer both rebuild their maps when the list grows.
- **The cap counts what stands in the circle** (trees and saplings, not stumps), 36 by default, plus the tiles other workers are walking to, so two planters can't overshoot it.
- **Both start questions kept their defaults:** plant all year; plant on worn paths and draw planted trees there (7c removes the paths).
- **The renderer keeps 2,048 spare instances** for planted trees and saplings in every tree mesh, and resizes saplings once a game day rather than every frame.
- **No browser in the cloud computer** (downloads are blocked there), so 6e was checked with a headless render test of the forest's instance counts and software-rendered sheets; the real look waits for 7d's short look.

## 2026-12-20 · 7c (Duet): walls you choose, gates that shut themselves
Owner's answers: all four recommended ("Go with all four").
- **One building kind, two grades.** The stone wall is `wall` with `grade: 1`, not a new kind, so every rule that knows walls (pathing, breach spread, demolish, the bot) works unchanged; the stone tool on a palisade is the upgrade (hp keeps its share of the new max). A gatehouse is a gate with `grade: 1`.
- **An open gate is no wall at all to raiders:** a plain step on the flow field and no target, and rams roll through. Open or shut changes the field, so a flip bumps `gridRev`. Shut at 64 m and open again past 80 m (16 and 40 m broke the siege runs: a gate still opening as the band arrived let it in). A gate never shuts on a raider standing in it. The test town's gate shuts before every raid, so `siege-check` and `headless-raid` only moved because the palisade is weaker (250 hp, was 400).
- **Roads beat walls only when paid for.** A road across a wall leaves a gate for 8 wood; without the wood the wall stays and the road stops there, so a road drag can never open a free hole in a wall.
- **The turn is sim state** (`Building.turn`, 0–3): `townView` stops hashing turns from the id. Old buildings got a hashed default once (`defaultTurn`), so test towns look as before.
- **The painted dirt paths went with no replacement**, as asked; the forest still clears trees under buildings and real roads.
- **No browser in the cloud computer** again, so the shots are software renders (`tools/wall-preview.ts`), said plainly; 7d's short look covers the real look.
- **Round 2: walls are drawn as straight lines over the tiles, not piece by piece per tile** (owner: "Straight diagonal walls"). The sim keeps its tiles; the drawing straightens each chain of wall tiles to within 0.75 tiles and lays stretched one-metre spans along it, so any angle reads straight and joins meet cleanly. Chosen over finer per-tile pieces, which still step on shallow slopes. The cost: the drawn face can sit up to 1.5 m off a tile's centre on a staircase.
- **Round 3: towers clip onto walls now; standing on them waits for 7j.** Placing a tower on a wall tile is one build rule (like the gate's) and the drawing already ran walls into towers, so it fit 7c. Standing on towers needs units with height (ladders, out of sword reach, range from up top), a sim change as big as a milestone that M8's ladders and siege towers share, so it got its own row (7j) just before M8. The tower's look follows what's beside it (lookout alone, log tower among palisades, stone tower by stone) rather than three kinds of tower, so hp, cost and the bot are unchanged; whether wooden towers should cost wood only is 7j's question 5.
- **Round 4: the stone wall tower is square.** The owner's reference (square, corbelled crenellated top, cross slits) shows where archers stand from overhead; a square plan also meets straight walls flush. On a diagonal-only run it turns 45° instead of getting a second model. The wood gate lost its roof at his word; the shield moved to the lintel.

## 2026-12-20 · 7e (Duet): hills, creeks, bigger trees, ore by kind, a ring of mountains
Owner's answers: slight rises near the keep for looks only, bigger hills further out; creeks that only walls can cross; trees as recommended (no answer); and for the border, "contain it, do whatever you want with the mountains and the haze".
- **Hills live in the sim's heights**, like everything since 6d, so footings, units and the floor agree. Near the keep they stay under 1.6 m and never make a tile steep, which keeps placement there as it was; the terraced hills start about 68 m out.
- **A creek is a tile flag, not water.** Walkable like a ford, so raids, pathing and the land checks for reachability don't move; only walls stand on it (his words), and a road across a wall on a creek leaves wall rather than a gate, since a gate is a building. Beds are found by a priority flood from the river so they only run downhill, and a creek that would need a deep cut is dropped instead of gouging the land.
- **Bigger trees are render only.** The sim's 10,000 trees, their wood and the woodcutters' haul are unchanged, so the economy doesn't move; giants are a per-tree hash weighted to deep forest.
- **The ring of mountains is render only too** (`ringHeight` past the edge): the sim's grid ends at the valley's edge, so nothing there needs to be walkable. Chosen over a haze wall because haze alone still showed flat ground on the overhead camera. The river's gorge closes again behind the ring so no line of sight leaves the valley. A check (`rimSightLines`) holds it on 20 spots per seed.
- **The bot mayor keeps winter firewood.** The new land moved two of twenty year-runner towns into a winter with no wood (main already ran thin: hungry mornings on several seeds), so from autumn it builds no house or storehouse while its wood won't last the winter. A bot change, not a rule change for players.
- **No browser again**, so the shots are software renders (`border-preview`, `tree-preview`, `ore-preview`), said plainly; 7g's short look covers the real look.
- **Round 2, the ring pulled in** (owner: "Pull"): crest 230 → 120 m, land drawn 640 → 480 m past the edge, zoom 850 → 720 m. The camera's limits moved into `cameraLimits.ts` (pure) so a check can hold them against the land: zoomed out it tilts up and drifts to the middle rather than show the haze past the drawn land. Tables, not a formula: a flat-ground formula ignored the frame's corners and the mountains, and was wrong both ways.
- **Passes are notches, not openings.** He wanted passes you can't go out through. Since nothing past the edge is walkable anyway, the blocking is for the eye: a rockfall in the saddle and the mountains closing again past it, so the passes read as ways out that are shut, and the rim check holds through them. Raids coming in through them wait for M8, where raids are reworked.
- **Round 3, softer and lower** (owner: "a little too tall and dramatic"): ridge 55–85 m with round tops and more forest, and a low far range behind the crest instead of height in the ring itself, because a lower ring alone could be seen over from 60 m up. The zoom stops at 500 m (owner: "can't zoom out to see outside the mountain border"), and its check now fails on any view past the ridge rather than past the drawn land; the cost is that the most zoomed-out view no longer fits all of the valley.

## 2026-12-20 · 7f (Duet): a small start
Owner's answers: "Go with all five" (costs, a first raid of 5 by day in the first autumn, spoils, no dropping a level, the looks).
- **The main building is still one kind (`keep`) with a level in `grade`**, like 7c's wall grades, so pathing, raids, the loss rule and saves needed no new kind. A raise is a build site on the same building (`work > 0`, `grade` already the target), and every rule reads the level as `grade − 1` while it builds, so the old level keeps working until the new one is done.
- **Towers unlock at the camp.** The plan had them at the hall, but then a camp has none in the first autumn and a palisade alone never held the 5 raiders (6/6 lost); with one tower it held 6/6. His answer ("a palisade and one tower should hold them") decides it over the unlock list.
- **Raids on the main building start 60 tiles out along their path** (`RAID_APPROACH`). With one region held, the valley's edge is a day and a half's march from a central camp, so a raid from there arrived after its day had passed. Counted in path steps, not field cost, because a field's cost swells next to walls and put the band at the door.
- **Test towns stay full keeps** (territory off), so `headless-raid`, `siege-check` and the army checks keep their outcomes; the new start is checked by the year runner and `test/seat.test.ts`.
- **The bot mayor raises first** and holds back houses while saving for the next level once it has the people for it; the year runner now passes only if every town reaches the keep.

## 2026-12-20 · 7i (Duet): lights and night sight
Owner's answers: "Go with all four" (torch 1 wood, lamp post 4 wood, 1 firewood a night per 10 lights; 8 m in the dark unless lit; villagers' lamp posts per 4 houses and 12 road tiles in your land; raiders can't put lights out yet).
- **Light is a mask of lit tiles,** rebuilt only when a light changes, plus the raiders' torches worked out once a tick; `canSee` is the one rule towers and archers share. Buildings that already carried lanterns in the render (the main building, houses, gates, towers) light their ground for free, so a town is never pitch dark round its own doors; only lamp posts and wall torches cost firewood.
- **Who carries a torch moved into the sim** (`carriesTorch`, the same raiders as before), so what is lit on screen is what the towers can see; `castLooks.ts` takes the raiders' body list from there.
- **The render-only road lantern posts are gone;** they showed light the sim didn't count. The villagers' lamp posts replace them.
- **Braziers** (owner, 2026-12-21, added to 7i before merging: placeable tower braziers "that merge with the wall or go on the current towers that emit a lot of lite"): a flag on a wall or tower tile, like the torch, not a building of its own, so walls, gates, towers and paths don't change. 6 wood + 4 stone; 10 tiles of light (20 m, a tower's day reach: a brazier tower sees all it can shoot at night); burns like 5 lamps, so a wall of braziers is a real firewood bill. The render's fixed point-light set gives braziers first claim; the rest are ground glows, so frame cost stays flat. Chosen by Duet; the owner can change the numbers.
- **Lamps wait and give way** (not in the answers; from the year runner): with only the four answers, bot towns grew half as big, because a new town already has roads in its land, so lamps took the first days' wood and their sites held the mayor back. Villagers now put up lamps only from a hall with 4 houses, in spring and summer, with 100 wood spare beyond the next level's wood and the wood stores at least half full; the mayor doesn't wait on lamp sites; a building, wall or road put over a lamp post takes its place, the bot's one-tile lanes ignore lamps, and villagers walk past a lamp post's tile (so lamps never block a plan or a path). Even so the poorest bot town (seed 6, the last to its keep before 7i too) reaches its keep on day 39 of 40: lamps and their firewood are a real cost to a town short of wood.

## 2026-12-20 · 7d (PC): controls
Owner's answers (question round, all the recommended ones): trackpad scrolling guessed, with a setting; box select, right-drag lines with dots, Move then a drag on a trackpad; N for raiders, nearest the keep first; always daylight changes the light only.
- **A drawn line sets each squad's width (`Squad.cols`),** not its men's places one by one. The sim already places men by slot from the banner, facing and formation, so the width is the one new number, and the dots come from the sim's own `slotPos`: what you see while dragging is where they stand (0.12 m in the browser, under 0.6 m over three seeds in the test). A line too short for a squad's ranks widens it rather than deepening past the type's ranks (archers two deep), and the dots show that.
- **Facing a drawn line: away from where the squads stand now.** They march up to the line and stop facing on, so "line up behind a wall" faces the wall whichever way the line is drawn. When they already stand on the line, the drag's direction decides (left to right faces away from the camera). A click keeps their widths and faces the way they walk.
- **Squads side by side in the order they stand along the line,** so their paths don't cross; each gets a share of the line by men × spacing.
- **Marching together is a pace, not a shared banner.** Squads sent together share a group (the lead squad's id, sent first; a new group under the same lead drops the old one's members), and each walks at the share of its speed that brings it in with the group's slowest (straight-line distance over speed). A squad held back by its own stragglers slows the others too. Straight lines, not path lengths: round a wall the far squad comes a little late.
- **Archers the player moves stay put (`Squad.placed`).** M7's archers on hold step behind the nearest friendly line; after a move they now stand where they were sent, until another order (charge, walls, gate, camp) or a rout clears it.
- **Right-click on raiders charges;** anywhere else it moves. With squads chosen a right-drag lays the line, so the camera turns with Q/E, the middle button, Option + right-drag, or Option + two fingers.
- **The trackpad is guessed per visit, not saved:** a pinch (Ctrl + wheel with small deltas) or an unshifted sideways scroll shows one; Safari's gesture events count too. The setting (Auto, Pans, Zooms) is saved. Scrolling pans like a page: scrolling down moves the view toward the bottom of the screen.
- **N steps through bands** of raiders and rams (within 18 m of one another), bandits at their camps left out; pressed again within 8 s it moves on to the next band. The raid button jumps to the nearest band; it used to average every unit that wasn't a villager, soldiers and the general included.
- **Always daylight** draws 13:00's light at every hour and leaves the sim's night alone; the fires' glow shows at 50% at night so you can see what's lit (see the fires line below).
- **A line drawn on a wall steps back** toward the squads (up to 8 m; gates count as open ground) until every man has open ground, so drawing on the wall lines them up just inside it, and the dots stay true.
- **Under always daylight the fires keep the real clock:** the views show flames and glow by the sim's hour while the sky shows midday (the views had hidden them by day).
- **The order input raycasts from each pointer event** instead of reading the build tool's once-a-frame point, so a fast drag (or a slow frame) never lays a line from a stale spot.

## 2026-12-21 · 7j (Duet): standing on walls and towers
Owner's answers: "Go with all five" (archers and the general only go up; a third more range and out of sword reach up top; stone walls get a walk with steps from inside, log walls only at their towers; empty towers still shoot; lookout and log tower 30 wood, stone tower 20 wood + 10 stone).
- **Height is a flag and a floor, not a third axis.** A unit is `up` or not, and its floor comes from the tile it stands on (`deckAt`), so pathing up top is a small search over joined high tiles (`deckNext`), not a second flow field, and the ground's fields and costs don't change. A climb is a timer on the unit, so saves and the hash stay plain.
- **Only finished stone walls and finished towers are high.** A palisade has no room to stand on (answer 3); a gate isn't high, so a walk is broken at a gate.
- **Climbing only from the inside.** A wall's foot is the open tile on the keep's side; a tower alone can be climbed from any side, since it has no inside. M8's ladders and siege towers will be the outside's way up.
- **A 0.35 m edge** lets a man up top stand just past his tile, so a diagonal run's corners join; past it he falls. The general settles 1 s after a climb, so walking on doesn't carry him straight back down.
- **Up top is out of the ground's melee both ways:** raiders' swords don't reach him and his blade doesn't reach them; the crowd doesn't push across. Raiders can still break the wall or tower under him, and then he falls.
- **Tower kind moved into the sim** (`towerKind.ts`), since it now sets both the floor's height and the cost; the render's `towerLook` reads the same function.
- **Test towns don't change:** their towers shoot by themselves and nobody climbs, so `headless-raid` and `siege-check` keep their outcomes; height is checked by `test/walks.test.ts` and squad-check's J and I.

## 2026-12-21 · 7g (PC): the horse is Quaternius's CC0 horse, not the code-built one
Owner, after seeing both side by side in the viewer: "the co0 is much better, use that" (the CC0 one).
- **The game's horse is the Horse from Quaternius's Ultimate Animated Animal Pack** (CC0 1.0, taken as one GLB from poly.pizza; `CREDITS.md`), baked into the crowd format by `tools/bake/animals.ts` (`bakeGlbAnimal`): geometry moved into metres, +Z forward, on the ground; 45 weighted joints; its own clips sampled at 60 frames a second.
- **The code-built quadruped stays as a tool, not in the game:** `tools/bake/quadruped.ts` (skeleton, hoof-path gaits with zero stance slide by construction), `loft.ts`, `horseBody.ts`. `node tools/bake-animals.ts --code` bakes it into `reference/baked-animals/` for comparison or a later animal the pack doesn't have.
- **Animals bake at 60 frames a second** (the header's `fps`; the crowd shader already reads it per file), and each clip carries its ground speed (`clips[].speed`, measured from the hooves for a downloaded animal).
- **Six clip slots like people's** (idle, walk, run = gallop, chop = graze, death = fall, interact = rear); a slot the source hasn't got shows idle (or the nearest it has), named so in the file.

## 2026-12-21 · Models and effort for the remaining milestones (Opus 5.6 and Sonnet 5.6)
The owner asked for a review of "the models assigned to them with a new 5.6 both opus and sonnet" and of "the effort level needed". It replaces the picks of 2026-12-17 (Opus 5.5, high for the hard ones, "no Sonnet"). The owner said yes to Sonnet on four milestones ("Sonnet OK", 2026-12-21).
- **From Anthropic's documentation:** both models start at medium, and a level isn't the same amount of thinking as on 5.5, so old picks don't carry over. On Anthropic's own coding benchmark (FrontierCode 2.0) Opus 5.6 scores 56% at medium and 57.6% at xhigh; Opus 5.5 scored 31% at medium. Sonnet 5.6 scores 47% at medium and 52.1% at xhigh, for half the price per token. Opus 5.6 is much better than 5.5 at vision, spatial work and 3D.
- **Judgment, from how milestones went here:** which ones stay high. Shape and hold work took the most rounds (7b needed three sessions), so 7g and 8b stay high. M8 and 9k set the balance everything rests on, so they get high too. 9, 9i and 11 go from high to medium.
- **Why Sonnet for 9e, 9g, 10 and 12:** each repeats a pattern the code has (production chains, wall upgrades, panels and the state hash) or stands apart from the sim (sound), with checks that say pass or fail. Visual, balance and trade work stays on Opus.
- **Not tested here:** neither model was run on a sample milestone at two levels. 9e is the first Sonnet one, and it shows whether the other three should follow.
- **Instructions:** nothing added to make up for a model's habits, since Anthropic advises adding such lines only once the habit shows up. Fixed instead: rules that contradicted each other for Duet, skills Duet can't load, stale lists.
- **Left for later:** the code map is about two thirds of `CLAUDE.md` and loads into every session. Anthropic advises keeping file layouts out of that file. Moving it to its own file waits for open branches to merge, since each adds rows.

## 2026-12-21 · Nature look (Duet): worn paths and cobblestone
- **Worn paths are look only** and kept out of the sim's state: they follow the villagers, so they can't change what a raid or a save hash does. 7c's "no automatic roads" stands: a worn path isn't a road and gives no speed.
- **Cobblestone is a second list beside `roads`** (`cobbles`, always among them), so everything that asks "is this a road" (gates, lamps, forester, woods) works unchanged. 1 stone a tile and 1.6x are first picks (`ROAD` in `config.ts`).
- **Stone runs out mid-drag:** it paves from the start of the drag as far as the stone goes, and says so, like walls.

## 2026-12-21 · Buildings pass (Duet): a better keep, and nothing clips
The owner asked to look at the keep and the other buildings, "Not clipping is a primary priority", and to redraw the ore and stone piles.
- **Clipping is a test, not a look.** Every part is convex, so each becomes a solid and overlaps are measured exactly. `test/clip.test.ts` fails when a model or the test town clips again.
- **What counts:** a part whose end comes out the far side of another, faces of different colours in one plane, a part or group touching nothing, props inside each other, a blocked door. A beam ending inside a wall is a joint, not a clip.
- **The pairs count too:** the check also covers the sets the game draws together (wall runs, towers on walls, gates in runs, a seat with its scaffold) and whole towns, because half the problems only showed there.
- **Yard props give way:** they skip a tile rather than stand in a door, tree or pile. Nothing in the sim changed: sizes, footprints, costs, door sides and standing heights are the same.
- **Triangles:** the keep goes from 2,244 to 9,606 since a town has one. The stone pile went down (464 to 440) since a map draws hundreds. Test town 454,448 before, 453,682 after; a bot town on day 26 357,150 before, 359,718 after; draw calls the same. Frame rate not measured on a real machine.

## 2026-12-21 · Buildings pass, round 2: moving parts live in the shader, and only show what the sim knows
A flag, a saw or a lit window is data on a model's part (`mv`, `lit` in `props.ts`), moved in the vertex shader, so a town costs one more draw call (all smoke, fire and sparks) and almost nothing on the CPU. Working parts run and forges smoke only while a villager is at work there; hearths smoke at meals, and through winter, only where somebody lives. The sim, saves and numbers are untouched. The clip check swings every moving part and follows the smoke (`moves`, `smoke`). Faces nobody can see are left out of the meshes (`hidden.ts`), so the test town went from 453,682 to 429,211 triangles with the richer models; a grown bot town went up 5% (359,718 to 378,991). Not measured: frame time in a browser.

## 2026-12-21 · Buildings pass, round 3: crops, winter smoke, a church and a tavern
- **The crop shows what the sim already holds.** The stage comes from the farm's stored food, the season and the time. Nothing new is saved and no number changed. Fields, crop choice and food stay in 9b.
- **Smoke is thicker in winter only** (owner), 1.6 times. Every chimney on a lived-in building smokes: houses at breakfast and supper, one house in three all day, all of them all winter; the keep always; the smithy and smelter while someone works.
- **The church and tavern are models only,** 3x3 tiles each, so 9c can place them once the owner has seen them. No costs, workers or menu entries.
- **After the owner's look ("Keep it, fix those two"):** loose rocks sit on a broad foot (`brokenStone`), and the grain is thin stalks with long leaning ears (a cone with `t` is pointed at both ends). A field in full grain costs 4,185 triangles, 1,705 more than the thick stalks; the lighter stone pile (440 to 388) saves about 28,000 over a map.
- **Triangles:** test town 429,211 before, 398,094 after; a grown bot town 378,991 before, 385,484 after, one more draw call. Frame rate not measured on a real machine.
## 2026-12-21 · Mace, crossbow and cavalry lance (Duet)
Owner: "Add a mace and crossbow weapon along with a calvery lance. Same deal with the upgrade process for general and maybe have the calavery hold the lance."
- **Read as:** the general buys each one separately at the smithy, like the axe and the bow (8b). The lance is the cavalry's main weapon (7h), and he can buy one for the saddle.
- **Only the models exist so far.** Prices, damage, reach, the crossbow's reload time and whether the mace goes with the shield are open, for the question rounds of 8b and 7h.
- **The rider sits on the 7g horse unchanged;** the horse and its armour are paused at the owner's word.

## 2026-12-21 · Army movements kept as they are, two fixes written down (Duet)
Owner, on the new army movements and two named fixes (stances too low, arm guards brushing a strap): "Keep it for now, add those to a note somewhere tho." They are listed in `milestones/army-raider-look.md` and not made. Death animations became milestone 7k, not started: "don't do it yet".

## 2026-12-21 · Re-plan: walls, tower engines, upkeep, going home, spoilage, burials, difficulty, new raiders
The owner's list is in `FEEDBACK.md`. Six new milestones (7m, 7n, 7p, 8a, 9a, 9m; no "l" or "o", which read as digits). The rest joined rows that existed.
- **Stairs go inside towers (owner), which overturns two of 7j's answers:** archers and the general were the only ones allowed up, and a stone wall had its own outside steps. Now every foot squad may go up, and only through a tower.
- **One big tower does two jobs.** The owner chose a wider 2×2 tower for the catapult, and today's 2.31 m tower has no room for stairs a man can walk. So the 2×2 tower gets the room and the stairs in 7m, and carries the catapult in 7n. The small stone tower stays with its ladder (a default, the owner can change it in 7m).
- **Upkeep goes before the raids.** Nothing in the game repairs a damaged building today, so yearly sieges can't be balanced until 7p exists.
- **Night is for sleeping, in the rules and not only the drawing (owner).** So it's a sim milestone of its own, 9a, before 9b: the farms, mills and shops of 9b to 9g would otherwise be tuned on round-the-clock work and then again.
- **M8 is split.** With new raiders, difficulty and a trebuchet it no longer fits one session. 8 is raids and raiders, 8a the siege and its engines. Where older notes say M8's ladders, siege towers or catapults, read 8a.
- **Burials wait for death animations.** Bodies vanished until 7k (built 2026-12-22), so 9m comes after it and after 9c's happiness.
- **Difficulty is Easy, Normal or Hard, fixed per town (owner).** The rules go into 8 as one table with Normal as the baseline, 9k balances each level, 10 draws the choice.
- **Order:** 7m, 7n and 7p come before 8 because each changes how strong a wall is. They don't wait for 7g's horses, so Duet can start now.
- **Either builder (owner, same day):** "I'm almost out of duet usage for the week, so make sure it is flagged as both unless it's not". The 18 open Duet milestones are now "Either"; the 7 PC-only ones stay. Still one at a time.
- **Fire gets its own milestone, 7r, before 8 (owner's ask, same day).** It was split over 8, 9c and 9h, so each would have built part of it. Now 7r builds it once and the others plug in. **Dogs are 9r, after 9d,** because herding needs sheep.
- **Every fire goes through 7r (owner's ask, same day).** Raiders' fire arrows (8) and burning pitch (8a), lightning (9h) and wildfires all use one "set alight here" call, so spread, firefighting and limits are tuned once. Wildfires have a size limit because he asked for small ones.

## 2026-12-21 · Buildings stand beside roads
Owner: "Make it so houses and other buildings have to be placed on roads."
- **Read as:** a road tile (gravel or cobbles) must touch one of the building's sides; a corner doesn't count. Dropping a building onto a road still replaces those tiles.
- **Exempt** (`ROADLESS`): walls, gates, towers, lamp posts and outposts. The defences follow the wall line, and an outpost is what opens new land to roads.
- **The road needn't reach the keep, and taking it up later leaves the building.** No starter road is laid ("Make roads not automatic", 2026-12-16); gravel is free.
- **The bot mayor** lays the road before it builds. It also moves woodcutters to an empty quarry when it has the wood for the next level but not the stone: without that, one of 20 towns missed its keep in 5 years.

## 2026-12-21 · Nobody goes through trees, props or buildings
Owner: "make it so houses and trees and other stuff have collisions, neither villagers nor the general can just run through them."
- **The player's general** is stopped before the sim gets his input (`steerGeneral`): trees, boulders, yard props, rock piles and bandit camps as drawn, and 0.4 m off buildings so the camera can't see in through a wall. Gates, ladders and wall steps still work. Stumps can be stepped over.
- **Villagers** walk round things as drawn (`villagerLife.ts`, `motion.ts`). The sim's villagers still cut through, so the economy's timings are unchanged. No state change, no save bump. Piles a quarry or a mine is digging stop only the general: the workers stand among them.
- **Lamp posts** are a post, not a solid 2 m square, for everyone drawn. **Yard props** no longer go where they'd plug a gap people walk through.
- **Warlords get their own milestone, 8c, and the map stays 768 m (owner's picks and question, same day).** 8 and 8a are full. On seeds 1 to 8 at least 5 camps sit 300 m or more out, so three strongholds have room; a 1024 m map would take a raider path rebuild from about 17 ms to about 30. Strongholds have open entrances because squads can't breach walls; that waits for Conquest mode.
- **Lighting (11a) comes after the art pass and before the optimization (13),** because it needs fire and weather to exist and must fit in the frame time. **Clean-up (12a) runs last before 13,** when no other branch is open. An after-battle report was offered and not picked.

## 2026-12-21 · Six clans, each with its own walls (7m)
The owner was asked to pick one stone and one log look, and kept all six: "save all of them and tie them to different clans". The clans are 9j's six houses. Each builds in one stone and one log look; every look serves two clans and no two clans share both. Gates keep one shape and take the clan's colours. **Not changeable while playing** (owner): the choice is made before the town is drawn. Dropped: a live switch.

## 2026-12-22 · Stone walls are manned only through towers (7m)
Owner: "Stairs inside towers. Make it have an interior because the general needs to go in. Also make it so other units can go on the wall."
- **One shape for everything:** the stair tower's plan is one file of numbers (`src/sim/stairTower.ts`). The men's way through it, the general's collisions, the model and the checks all read it, so what's drawn and what's solid can't drift apart.
- **The walls' own steps are gone.** A wall is reached through a stair tower (30 wood, 40 stone, from the manor) or, more slowly, the small stone tower's ladder. Gates break the walk: each stretch needs its own way up.
- **Every foot squad goes up;** archers take the posts first and the others fill the gaps and strike down over the parapet. Palisades keep their posts on the ground.
- **The sim keeps men on its tiles; only the drawing moves them** onto the walk as drawn, up to 1.7 m away on a curve. Dropped: curved walls in the sim, which would have changed every raid.
- **The builder's own numbers, open to change:** 1400 hp; the tower shoots nothing itself, the men on it do; 15 damage to men inside when it falls; 3 s and 5 damage to climb down from a wall cut off from its tower.
- **Saves:** version 17. Versions 12 to 16 are carried over; older ones start a new town.

## 2026-12-22 · Fewer checks while building
Owner: "I'm worried there are too many checks that slow down development when other later checks like the optimization pass and balance pass are planned." The rules are in `CLAUDE.md`, "Which checks, when".
- **Measured over 46 PC sessions:** checks and pictures were about a third of the token cost, visual checks half of that. 28% of clipping and motion runs reported a problem.
- **Moved later:** 20-seed economy runs and number tuning to 9k, frame-time tuning to 11a and 13. The economy milestones from 7p on use 4 seeds.
- **Split:** `test/farm.test.ts` took 204 s of the suite's 206 s, so it is `test/slow/farm.test.ts`, run by `npm run test:animals`.
- **Kept:** same-seed, save and purity tests, because those bugs are much harder to trace later. The risk taken: with 4 seeds, a town that fails on a rare seed is found at 9k.

## 2026-12-22 · The general works: hunting, fishing and building are one milestone (9n)
Owner: "Is there anyway for the general to fish or hunt or build? If not, you should make that a milestone", and "Just have it so the general has an interact to put the deer caris or the fish somewhere in there respective huts".
- **He carries the catch home himself** and puts it away at a spot in its own hut (owner). Not chosen: food going straight into the stores, or villagers fetching it.
- **Building moves from 8b to 9n.** All three jobs share one interact key and the same kind of first-person hold work, and 8b is full with the weapons, the horse and fighting from the saddle. The cost: helping to build comes later.
- **After 9d,** which makes the deer, the fish and the huts. 9d's row now asks for deer with a place in the sim, sharing the hut's stock; a herd that is only drawn could not be hunted.

## 2026-12-22 · Engines get a tower of their own, built empty (7n)
Owner, while it was being built: "Make the engines bigger, they should take up the whole tower", "Should they have their own bigger towers?", "Make them so you can add them to empty towers. Are you doing engine specific towers or no?"
- **One engine tower for both,** 2×2 and stone, built empty; the engine is added, taken off and swapped later. This overturns 2026-12-21's "one big tower does two jobs": an engine that fills the roof leaves no room for the stairs' head or for archers.
- **Archer towers and stair towers don't take engines.** Dropped: the ballista on the small stone tower.
- **Its crew climb ladders on the town side,** and nobody else goes up. In a wall it cuts the walk in two, as a gate does.
- **The builder's own numbers, open to change:** 30 wood and 60 stone, 1400 hp, two villagers an engine all year; ranges, damage and loading times in `ENGINE`.
- **Saves:** version 18, carried over from 17.

## 2026-12-22 · The full year runner waits for the balance pass (9k)
Owner: "What is the point of the runner check? Can that be saved for the balance pass?" It grows 20 bot towns for 5 years with no raids, to see that nobody starves and every town still reaches a keep. That is a balance question.
- **`year-runner 20 5` runs in 9k.** Where a milestone's row or notes ask for it, a milestone that changes the economy (7p, 9a, 9b and on) runs `year-runner 4 5` instead, so a broken economy is still noticed; the others skip it. (The short run is the builder's default, open to change.)
- 7n was its last full run: 20/20 towns lost nobody and reached a keep.
- **`CLAUDE.md` split the same day:** its tool list is now `TOOLS.md` and its file map `CODE_MAP.md`, word for word, searched when needed. It was 56 KB, read on every call; now 7 KB.

## 2026-12-22 · 7p: the hut only repairs, half condition in two years, rubble gets rebuilt
Owner's answers to 7p's questions, all as recommended; the details are in `milestones/7p-builders-hut.md`.
- **Rubble is a list of its own, not a building.** The grid under it is free, so paths, wall walks, lights and stairs need no special case, and raiders walk through a breach until it's rebuilt.
- **The oldest woodcutter gets hands before the hut, the other woodcutters after it.** With the hut ahead of them all, two of four bot towns starved; behind them all, a town with many woodcutters would never staff it.

## 2026-12-22 · Fire: rare accidents, your own burning shots, log walls burn, small wildfires (7r)
The owner took the recommended answer each time: accidents happen but rarely; tower engines can shoot fire once there's a keep; log walls burn slowly and stone never does; a wildfire takes 10 to 40 trees. A burnt building stays as a shell that costs half to put up again. The main building never burns down, because only raiders end a game. Everything that starts a fire goes through one call, `setAlight`, so raiders (8, 8a) and lightning (9h) only have to call it.

## 2026-12-22 · Troops and scouts (7h)
- **Scouting is "click a region"** (owner). A scout is a villager who sets out and goes back to work, because a new town has four villagers and can't lose two for good.
- **Horses are bought for gold** at a stable from the manor on; one count for the town. **Armour is an upgrade per squad and gives health** (owner: "Plain until upgrade, armored cavalry has more health").
- **Who beats whom is a damage table** (`VS`) plus the lance's charge, which a braced pikeman doesn't suffer.
- **Squads have a side.** Raiders have no troop types yet, so the match-ups are checked with enemy squads in mock battles; 8 and 8c can use them.
- **A claim no longer shows the land beyond it.** Every region has to be scouted, or walked into by a squad or the general.

## 2026-12-22 · Raids and raiders (8)
- **You know nothing until the horn.** It sounds a day ahead; only a finished scout post names the side. So the raid line reads "No raid in sight" before it, and a band nobody has seen is left out of the count and the N key.
- **New raiders reuse the bodies there were.** Archers are hooded scouts on the town archers' movements, slingers come from both bands with a sling on a bone of its own, horsemen are reavers in the lancers' saddle and share their frames file. Torch-bearers needed no new body.
- **Raider horsemen wear dark red and hide, not the town's crest,** so the two sides can be told apart from above.
- **Difficulty is set by `?level=` for now;** the choice on screen is M10's.

## 2026-12-22 · Death animations (7k)
The owner took the recommended answer each time: falls that fit the hit, bodies until the fight ends, small pools from above with a setting, the view falls with the general.
- **The fallen are drawing only** (`src/render/fallen.ts`): found by comparing the units before and after a step, so the sim and the save know nothing of them.
- **Falls are made clips, no ragdoll:** key poses settled on the ground frame by frame. Weapons stay in the hands, so nothing has to be drawn on its own.

## 2026-12-22 · The siege (8a)
The owner took the recommended answer each time: the Great Siege in year 5, two to three days a siege, ladders you can push over, a trebuchet only riders can stop.
- **Year 5, not 8 to 10,** so a game can be finished. A siege comes every winter: ladders in year 1, a ram from 2, a siege tower and catapult from 3, a trebuchet from 4, two of each engine in 5. Ordinary raids bring no engines.
- **The engines are units of kind `ram` with a name in `Unit.engine`,** so towers, soldiers and the general fight them with the rules that were there.
- **A ladder can be pushed over only while nobody is on it,** and the climbers behind the next man wait back from the foot, or pikemen on the wall kill them all there.
- **The bot mayor defends only when raids are on,** so the economy runs stay as they were.

## 2026-12-22 · The general's gear (8b)
The owner took the recommended answer each time.
- **The horse turns where you look;** W and S set the pace, Shift gallops. Works on a trackpad.
- **In the saddle: lance, sword, mace, bow.** The axe and the crossbow need both hands and his feet on the ground.
- **The horse has its own health.** Killed, it throws him and a new one costs full price. Left standing in the field it can't be hurt.
- **Middling prices:** 40 to 90 gold and a little iron a weapon, 120 gold for the horse. What he owns he keeps.
- **The torch goes in the shield hand,** so it gives light or a block, never both.

## 2026-12-22 · 8c: how the warlords' raids work
Owner: small camps grow a man a season up to 10; a stronghold pays gold, weapons, his banner and his region at once; in the Great Siege each one left leads his own part; no peace or tribute here.
Chosen while building:
- **Turns.** The first raid stays the wild's, small and by day (7f). After it each raid that isn't a siege is one warlord's, each once in every three. A beaten one's turn is a plain band at 0.6 size, so the game never goes quiet. Clearing all his small camps cuts his bands to 0.6.
- **Not every band keeps to the frontier.** The Grey Widow and the Hammer march on the main building, a partial departure from the frontier rule of 2026-12-13: a weak wall and a gate are what they're about. The Torchman keeps to the frontier, the Red Rider to outposts.
- **The Red Rider never storms walls.** He plunders what lies outside them and rides off when nothing does. In the first check he was the worst of the four against every walled town.
- **The Great Siege** gets 10 men a warlord left on top of its own, so leaving them all makes it harder than 8a's.
- **A stronghold takes an army:** its men have 2.4 times a raider's health and hit twice as hard. As plain bandits a full army lost nobody.
- **`lord-check` compares a town with its fault and with it put right,** not harm alone, which mostly counted how many houses stood near the wall.
- **The flags (owner, 2026-12-22, over four rounds):** "more inspired by time period stuff", then "ditch the torch and the hotshot and the spider, make the axe look better" (read as: torch, horseshoe and spider go), "The moon and star is fine", and the banners outside the camps were "comedically large". So: heraldic flags flown from the side of a lance, a two-colour field and one big charge: the Torchman a gold sun on orange and red, the Grey Widow a moon and three stars on slate, the Hammer a poleaxe (axe blade and hammer in one) on blue, the Red Rider a horse's head on crimson. The gate flags are about half their first size.
- **Captured flags stand by the main building,** at the first place round it clear of stalls and wells, not inside it.

## 2026-12-22 · 9d and 13 are each split in two
Owner: "9d into hunting and fishing, then livestock" and "13 into the optimization pass, then ship".
- **9d is hunting and fishing** (deer, fish, ponds, huts, smokehouse); **9p is livestock** (coops, pastures, pens, horse breeding, winter feed). Dogs (9r) need only 9p, and the general's hunting (9n) only 9d.
- **13 is the optimization pass,** with the raid stutter first; **14 is the release** (credits screen, Firebase).
- **Older entries keep their wording:** where they say 9d for sheep or pastures read 9p, and where they say 13 for the release or the public site read 14.
- **The builder's own choices, open to change:** the numbers 9p and 14, the smokehouse staying in 9d (its meat and fish come first), and the new checks in 9p, 13 and 14.

## 2026-12-22 · Milestone 9: the general in the real game
Owner: a cheap ransom, three keys for the squads, "climb up, press E" for the ballista, worth 4 or 5 raiders on foot.
- **Ransom:** 30 gold and 15 food, rising slowly. Not while a raid is on (owner, 2026-12-23).
- **Carried off (owner, 2026-12-23):** the two nearest raiders with a clear way carry him off the field between them, slung under a pole ("Have it so two carry him between them"). Kill either and he's dropped till another comes; a raider with nobody to help takes him alone, over his shoulders. "If the raiders are all killed but the general dies first he should still end up at the camp": killing them all doesn't save him. If he falls where none of them can reach him (a wall top, behind closed walls), he lies there till the raid ends and is then at the camp.
- **He was far too strong** (8 raiders in about 4 s). Now a swing catches one man, raiders rush him, a blow already on its way still lands, and theirs hurt him half as much again.
- **At a ballista the eye rides the weapon** and the bolt crosses the line of sight at 35 m.
- **Builder's choices, open to change:** men on walls ignore his calls; following squads hold when he's left; the axe is left stronger than the sword (worth 8).

## 2026-12-23 · 9a: longer days and seasons, and the Great Siege in year 4
- **Days are 4 minutes, three to a season** (owner: "Make the seasons longer and have three days per season"). Work stops at night and is a fifth quicker by day, fields hold 240 instead of 160 and stores 400 + 250 each (were 300 + 200), because a town must now live nine days between harvests, not six. Towns end each year a little bigger than before; per day they grow slower.
- **The Great Siege comes in the winter of year 4, not 5** (owner: "Maybe make the big raid at 4 years to speed up the gameplay"). It keeps its 50 men and its engines; the winters before it climb faster (10, 20, 32), and the first trebuchets now come with it.
- **The siege camp spans two days** (owner, 2026-12-23: "I like how the camps stay for two days to build"): from 13:00 to 11:00 the next day, with slower engine building so they don't throw for longer than before.
- **Work far from home (over 80 m) is slept at**, or those men walked all day and never worked (builder's choice).
- Nights: home between 20:00 and 21:00, up between 5:00 and 6:00; soldiers, engine crews and a night watchman or two stay up; a house hides twice its own number in a raid (owner).

## 2026-12-23 · Bot-town runs wait for the balance pass (9k)
The owner asked during 9b whether the checks could be saved for the balance milestone, and said yes to this split: the bug tests (`npm test`, typecheck, build) still run once before each milestone's commit, because a break is cheap to find while it's fresh; the year runner doesn't run in ordinary milestones at all (it was `4 5` whenever the economy changed). This wins over "`year-runner 4 5` passes" in the rows of `GAME_DESIGN.md` and in older notes. 9k, 11a and 13 stay the milestones that check everything.

## 2026-12-23 · 9k is split: 9k tests, 9l fixes
Owner: "Split milestone 9k into two, a testing milestone and a fixing milestone". 9k runs every check that was put off and writes one list, worst first, without changing the game; the owner picks from it; 9l fixes and balances, then runs the failing checks again. Older notes that leave something "for 9k" still hold: 9k collects it, 9l fixes it.

## 2026-12-23 · 9b: fields, bread and berries
- Owner's answers: a farmhouse with fields dragged round it, bigger farms cost more, bread feeds more, medium spoilage, a low woven fence.
- A field is a rectangle in `s.fields`, not in `grid`, so people walk over it. Fence price per farmhouse: 9 tiles free, 1 wood each to 24, 2 wood each past that, 48 at most.
- Villagers' paths step over a fence only where no gap is near (a cost on the step, not a wall), so nobody can be shut in by one.
- "Food" is bread, vegetables and berries; wheat and flour can't be eaten. Camp spoils and the starting food come as vegetables.
- Spoilage is whole pieces with the remainder carried over, and draws nothing from the sim's random numbers.
- Drawing half: food is one HUD cell split by kind; a mill's sails turn with the miller's work, so an idle mill shows; berry bushes stay out of unexplored land like stone and ore.
- Farms should be drawn out of the town (owner, 2026-12-23), by what the ground bears rather than by a ban; planned as 9c's question 6.

## 2026-12-23 · 9c: water and happiness
- Owner's answers: a gentle effect (work 15% faster above 60, slower below 30; under 15 for 3 days one leaves each dawn), church and tavern worth 20 each, three tax levels, crowded or walled-in fields bear down to 60%.
- **Two sizes of church and tavern** (owner: "a smaller wooden church that you upgrade to a gothic church. The gothic church has more range", "Same with the tavern", "Put the bigger ones behind a larger town hall level"). Small ones need a hall, grand ones a manor. Both stand on the plot the grand one needs (5 x 5, 4 x 4), so an upgrade never lacks room. Reach: church 16 then 28 tiles, tavern 13 then 22. It is `grade` 1 of the same kind, like a stone wall, and serves nobody while it's built.
- **Buildings stand on banks of earth, not stone slabs** (owner: "the brown plots ... make them merge with the ground"). The bank uses the valley floor's material and position-based UVs, so grass, paths and snow run over it. Towers and gates keep stone footings. Render only: people still walk at the land's height.
- A town of up to a few dozen people is content with little (a floor under the score that fades as it grows), so a new town isn't punished for having no church.

## 2026-12-23 · 9m: the morgue and burials
- Owner's answers: a grave for each of the town's own and one pit for raiders; happiness drops from the second day for bodies near homes, for a season at most; in winter the dead wait in the morgue (30).
- **The dead are in the sim, their bodies are not.** `state.dead` says who lies where; `fallen.ts` draws them from it, so a loaded game shows them too.
- **A graveyard remembers which graves are soldiers'** (`arms`), so they get their own stones. Everything else about a grave's look comes from its number, so nothing more is saved.
- **Four tiles of a graveyard hold no graves** (pit, yew, way in): it reads as a churchyard and the porch never stands on a grave.
- A side's last tile is never a gap in a fence or wall (fields too).

## 2026-12-23 · 9d: hunting and fishing
- Owner's answers (all as recommended): the herd bolts from a shot; a switch on each hut, "Leave half" (on at first) or "Take all"; huts work rivers and ponds; rough frontier look.
- **Split in two** (owner: "Do the logic in one session, then ... the models in another session"): 9d has the rules, 9d-b the models. Until then the huts stand in other buildings' models and the deer aren't drawn.
- **Smoked food is a kind of its own**, made in batches of 10 from meat or fish with a wood, not a slower rate for what lies in the stores: it goes through the same workshop, store and pantry code as bread. It adds no variety to happiness beside fresh meat or fish.
- **Each deer is in the sim, fish are a count per water** (a pond, or about 40 tiles of river): 9n's general shoots a deer, but only casts a line.
- **Deer and fish move by hashes of the seed and tick, never the sim's random numbers,** so raids and the rest play out as they would without them. Like the villagers, sim deer cut through trees; the drawing walks them round.
- **A pond is a river that doesn't flow** to the drawing (`Stream.still`), so banks, reeds and winter ice came with it.

## 2026-12-23 · 9p-b: the livestock, drawn
- **Owner's answers:** the newest few of a herd are smaller; sheep and cows lie down on the pasture at night; the byre is a timber barn with a hay loft.
- **Where an animal stands is made up by the drawing** (`flockLife.ts`), never saved: the sim still only counts them.
- **Two bodies an animal:** a light one from above, the full one when the camera is close (hen 6 m, pig and sheep 9, cow 14), in first person too. The owner asked for this in first person and, told it was being drawn further out, said not to extend it: the distances stay.
- **Dogs (9r) are shelved** (owner).

## 2026-12-23 · 9p: livestock
- **Owner's answers:** all four animals; winter feed is hay cut from the pastures; pastures are dragged like fields; **the keeper decides alone what to slaughter**, with no controls.
- **Pastures are their own list, not fields with an animal for a crop:** they share the ground rules and fences, but a herd, hay and a byre have nothing to do with tilling.
- **The sim counts animals and gives them no places.** Nothing hunts or steals them yet, so where each stands is only drawn.
- **A new herd is free and a dead one starts again in spring,** so a bad winter costs a year, not the building.
- **Foals need hay,** which ties horse breeding to having pastures; bought horses still need none.

## 2026-12-23 · 9n: the general's own hands
- **Owner's answers:** buildings are placed only from above; he works like three villagers; a catch with no hut spoils after a day; one deer or five fish.
- **One key, E, takes a tool out and puts it away; the mouse works it.** A weapon key drops the load and draws, so a raid never catches him with full hands.
- **The hut's own worker still turns his catch into food,** so a deer is counted once, and a hut without a worker makes nothing of it.
- **The deer's head is not in his view** (owner: "Don't be able the see the deer head when holding it over your shoulder"): only the bound legs in his fists.
- **A deer on the bench is always drawn as a doe,** because a stag's antlers would go through it.
- **No outside view of a load or a tool:** he loses both on leaving first person.

## 2026-12-23 · 9e: ores, steel and copper wares
- **Owner's answers:** steel is a button on the squad; copper wares go to homes first and pedlars buy the rest; the mint needs the manor; coal burns in the forge and smelter only.
- **One mine for every ore:** it digs the seam it stands on, so a new ore needs no new building.
- **Wares took 5 points from the tavern** in the happiness score, which stays at 100.
- **Seams are far out,** a day's walk from the keep, so a mine needs a storehouse beside it. The mine's tooltip says so and the bot builds one.
- **The forge is the first design, refined:** a brick bottle kiln beside a trip-hammer shed. An open hearth with moving flames was built and dropped (owner: "I liked the original design just refine it. Don't worry about the animated fire but keep the smoke"). It smokes even with no smith; its coals glow but don't move.

## 2026-12-23 · 9f: market and trade
- **Owner's answers:** a caravan card and standing orders, both; the weaver takes wool and flax; cloth is only for selling; raiders can rob a caravan.
- **A wide gap between buying and selling prices** keeps resale from paying, instead of a rule against it. A test searches 40 seeds over 5 years.
- **Pedlars need a market now,** so copper wares no longer sell by themselves without one.
- **Caravans always bring bread and vegetables,** so gold can always end a food shortage.

## 2026-12-23 · 9t: town events
- **Owner's answers:** a noticeable tag at the side, and a card in the middle once you click it, which pauses the game; sickness keeps people off work, and only a hungry or very unhappy town can lose someone, with a choice that prevents it; the merchant is a rare one-off offer; events are an opt-out when the town is made.
- **A card waits a day and none starts within a day of a raid,** so a card is always settled before the raiders come.
- **Which event comes is hashed from the seed and the count,** not drawn from the sim's random numbers, so opting out changes nothing else.
- **Paying tribute skips the raid** (`nextRaid++`) instead of adding a truce. Sieges can't be bought off.

## 2026-12-23 · 9g: upgrades
- **Owner's answers:** a better house gives "Room, happiness, and taxes"; new huts to start, the old houses become cottages, stone houses on top; work buildings get "Faster, bigger, more squads"; towers get more range and hp, not damage.
- **A building works on while it is built up.** The upgrade is counted in `Building.up`, apart from `work`, which everywhere means unfinished and shut. The church and tavern still close (9c).
- **Happiness still adds up to 100:** homes are worth 5, taken from warmth.
- **A great tower shows by its slate roof, stone skirt and banners,** because plain towers already had a roof.

## 2026-12-23 · 9h: weather
- **Owner's answers:** the recommended one each time: mostly clear, a fifth off range in a storm and off speed in heavy snow, lightning a small danger, a sign by the clock with tomorrow's weather. During the build: "Make it so snow goes onto the buildings".
- **A day's weather is worked out from the seed and the day,** not saved or drawn from the sim's random numbers, so tomorrow's can be told and nothing else shifts. `SimState.weather` only holds it still for tests and tools.
- **A storm never uncovers a wall or the keep:** men who stand and fight are hit at full range. A flat cut lost 6 of 20 raids, because towers are placed by their fair-weather range.
- **Lightning's share on buildings grows with how many tall ones there are,** or a small town's main building would take nearly every strike.
- **Snow on roofs is in the town's shader,** on faces open to the sky, worked out once a model: no extra draws.

## 2026-12-23 · 9i: rising buildings and job motions
- **Owner's answers:** "Three stages" for new buildings; "New motions. Some can go inside if it makes sense"; upgrades keep the scaffold round the old building.
- **Stages are shared by footprint size,** not made for each building: 15 models cover them all.
- **Crafts bring their own trough, tub or stump in the motion,** so hands always meet it and no building model had to change. They work a step out from the front, where nothing else is drawn.
- **Indoors: the priest and the minter,** because a church and a strongroom are where that work happens. The rest stay in view, so the town looks busy.

## 2026-12-23 · 9j: heraldry
- **Owner's answers:** the six houses and bonuses as proposed; the full crest maker; "One screen before start. Also make it so you can make your own flag and it flies on all of the buildings instead of the default one". So the flag has its own cut (square, swallowtail, pointed, three tongues), and it replaces the red and gold flag, arms and hung cloth wherever a building had them. Buildings that never had a flag didn't gain one.
- **The house and crest are asked before `main.ts` loads,** because walls, flags and dyes are baked into the models. "Start a new town" therefore reloads the page.
- **One drawing for everything:** crestArt.ts makes the pixels for the menu, the flags and the shields. No body was baked again: the shield's painted face is found from its paint.
- **Symbols are counterchanged** (they take the other dye where the pattern does), so every pair of dyes and patterns reads.
- **Every squad flies the crest,** with a thin streamer over it in the colour that tells its kind.
- **15% of small loads is carried over in hundredths** (`Noble.due`), so stores stay whole numbers.
- **A town made without a house (tests, tools, the bot) has no bonus,** so 9k can compare houses with a plain town.
- **A crest is never stretched** (owner, 2026-12-23: "looks stretched across the shield"): on a flag or shield of another shape the drawing is cropped round its symbol (`armsAttribute`; a test checks every one in the town).
- **Painted-log walls follow the crest** (owner, 2026-12-23: "Make them follow the crest"), instead of 7m's fixed red and cream; the timber towers' roofs are the field's dye, a little darker.

## 2026-12-23 · 9s: warlord faces and parleys
- **Owner's answers:** the look came out of three rounds of samples: crude cut-paper faces with no box, a small shape behind the head (a sun, a moon), an inked border, plain yellow paper. A truce "may break"; tribute moves to the parleys; about two a year; "Each house should also have a ruler".
- **The card says the odds** of a bluff and of a broken truce, so an answer is a bet the player can weigh, and each warlord's odds suit his voice (the Hammer keeps his word, the Red Rider doesn't).
- **The dice are hashed from the seed, the raid and the card,** as in 9t, so parleys move nothing else in the town.
- **The sim notes who spoke and when, not what:** all the words are in `src/ui/lordWords.ts`.
- **Your ruler speaks the answer on a second page,** with "Think again", so the warlord keeps the picked layout to himself. A town without a house skips it.
- **Faces are SVG shown as images,** so the paper filters run once and not every frame.

## 2026-12-23 · 9k: soldiers over empty towers
- **Archer towers will need people in them** (owner: "Have manner towers be the main option", meaning manned; built in 9l). Why: a tower shot like 2.3 archers for 30 wood with nobody in it, and the bot won all 40 Easy and Normal games almost without soldiers.
- **Villagers shoot slower than archers** (Claude's starting point, to be tuned): with a crew at full speed the bot still won 8 of 8 Normal games, at half speed 2 of 8. So an early squad from the hall goes in with it.

## 2026-12-23 · 9u: ranges and stock counters
- **Owner's answers:** a soft fill with a clear edge, one colour per kind; shown while placing and when picked, no show-all key; a paper tag with a picture and a number; tags when zoomed in, and at any zoom for the spots a food hut lives off.
- **Changed after the first pictures (owner, 2026-12-23):** a fainter fill (about half); the tag became a circle with the food's picture and a bar round it that runs down as the spot does, with no number. A mark stands on a real thing (the patch's middle bush, a living deer, deep water), not on an average point between them, and patches no longer chain across a field. Then: marks look like torn, inked paper; bushes within 12 m of a patch's middle are one patch, and marks of a kind that crowd each other on the screen show as one, with their stock added up.
- **One list of ranges, `src/sim/reach.ts`, read from `config.ts`.** The rules keep their own checks; the test runs those rules on both sides of every edge, so the drawing can't drift from them.
- **A building's main range is filled, its others are dashed rings** (a tower: shots, then homes that feel safe, then light), with a line at the foot of the screen saying which is which.
- **A placed tower's ring is its fair-weather range; a standing one's shrinks in a storm,** as its shooting does.
- **Overlapping ranges of one kind are one shape with one outline** (owner: "There are way too many overlapping lines on the field image"). The one being placed keeps its own ring over them.
- **Dragging a field, pasture or graveyard shows every farm's, byre's or morgue's range,** because that is what decides where it may lie.
- **A hunting hut's range goes by a herd's home woods,** which is the rule, so its deer may graze just outside the ring; the line says so.
- **Bushes standing together share one tag,** and out of season they have none unless a gatherer's hut is placed or picked.
- **No tag on land nobody has scouted.**

## 2026-12-23 · 9v: squad tactics
- **Attack for every squad, Charge for knights and cavalry** (owner). The order called Charge since M7 is now Attack and works exactly as before; the new Charge runs straight in, with one hard blow each after a run-up.
- **Shield wall, brace and volley are a stance on top of the order,** not orders: a shield wall can march, and archers can volley from a wall. They last until the next order (owner); only a move keeps the shield wall up.
- **Each has a price instead of a waiting time** (owner): a shield wall is slow and hits softer, braced pikes are weak against men on foot and hold their places, volley archers shoot at nothing but the ring, a charge needs room to run.
- **Pikemen standing still brace by themselves** when horsemen ride at them, unless more men on foot press them (owner). Nothing else happens without an order.
- **A volley's arrows fall where they were sent,** not at a man: good at a crowd, poor at men spread out, and only loosed while somebody stands in the ring.
- **Circles under each man, orders by squad** (owner: "small circles around each individual unit instead of the whole squat, but you only have squad movements still"). Clicking one man still picks his squad.
- **Tactic keys are Shift + a letter,** because every plain letter is a building or the camera.

## 2026-12-23 · 9l: tower crews, the hall's squad, mercenaries
- **An archer tower shoots only with people in it.** When raiders come, up to half the town climbs, two to a tower, the towers nearest the raiders first; nobody has to click. Archers sent up with Walls take over, shoot twice as fast as two villagers and a fifth further (as fast as two villagers since session 3: they have their own bows as well).
- **The hall trains one squad of six** and comes with six old weapons, so a town has soldiers before its first siege; the barracks stays at the manor (owner).
- **A squad with no order defends the town and walks back** (owner). Hold, or a line drawn for them, keeps them where they are. A small squad doesn't walk out to a band that outnumbers it by far; it fights at the main building.
- **Gold hires mercenaries, not townsmen** (owner: "Make the hiring for gold be mercenaries that have their own crest and cost gold to hire and upkeep"). Four companies, one for each kind of soldier. They eat nothing of the town's, aren't refilled, take no steel or horse armour, and leave the first dawn they aren't paid.
- **They march in by the caravans' road** (owner: "should march into town and take a second to get there"), from 40 tiles out, about half a minute.
- **Whose crest a man wears rides on his skin colour's number** (`withCoat`, `src/render/crowd.ts`), so no crowd needs another attribute, and all companies are drawn in the same draw calls.

## 2026-12-24 · 9l: the economy
- **Loads, not prices, held the town back.** Stone, wood and ore lie 35 tiles or more from the main building, and a man who carried 4 stone spent 3 to 4% of his day digging. Quarrymen and miners now carry twice as much and woodcutters 8 instead of 5, each for a longer spell of work. With that the manor comes in year 2 instead of year 3, and the mines, smithy and barracks behind it get used.
- **No level starts with less than 50 stone,** because the hall costs 40 and the quarry needs the hall (Hard had 35 and could never be won). **A beaten raid also leaves 2 stone a raider,** so a town that spent its first stone on something else isn't stuck for good.
- **The keep costs 300 wood, 250 stone and 150 gold** (400, 400 and 50 before): less of what's scarce, more of what lay idle.
- **The brewery stops at enough ale** and leaves the barley, which keeps; an order to sell ale keeps it brewing. Homes drink more (one ale a day for every 3 homes, 5 before).
- **Builders camp at a far site** (owner: "Yes, have builders camp at the site"): over 80 m from home they sleep in a tent beside it, so nobody walks home past midnight. A tent goes up from 18:30, only for a real night out, and stays till the building is done. It isn't a shelter: a night raid sends campers running. Kept out of the saved state (it follows from what they're doing).
- **The iron chain stays at the manor.** Opened at the hall, 5 of 6 bot towns fell within two years, against 2 of 6 without it: small towns were spread too thin.

## 2026-12-24 · 9l: raids and sieges
- **Hard's first year is Normal's; it pulls away from the second on.** A town has 7 to 14 people in its first autumn whatever the level, so bigger bands then only decided the game before it began.
- **Archers in a tower don't speed it up beyond two villagers.** They shoot their own bows from up there, so at full speed each man counted twice. They still add their bows and a fifth more range.
- **The charge and the volley are a little weaker, not cheaper or dearer:** each still beats plain orders at what it's for.
- **The Great Siege keeps its size and is announced in spring.** The warlords' men were 30 of its 80 on Normal and nobody was told that beating one keeps his away.
- **Parley prices stay.** Paying helps about as much as it should (9 of 12 games won against 8 of 12 refusing), and the days between cards stop a town from buying off everything.

## 2026-12-24 · 9l: the three difficulties
- **The first year is small on every level** (bands of 4 and 7, a siege of 9). Most Normal towns that lost fell to that first siege with 4 to 12 people; it decided the game before it began.
- **Normal's raids grow faster from year 2 on** (sieges of 23, 38 and 60 men; 20, 32 and 50 before). With the kinder first year the test mayor won 79% of 72 games; the target is 65%. The last step was the owner's: "Make normal slightly harder", set by hand and not measured.
- **Easy and Hard keep the raids they were measured with;** only their multipliers changed, because Normal's numbers under them did. Easy at 96% is left above its 90%.
- **Tune on some seeds, measure on others.** Normal looked right at 67% on the 24 seeds it was tuned on and won 85% on 48 fresh ones.

## 2026-12-24 · 9q and 9w: two new milestones, both shelved
- **Work clothes for certain jobs (9q) and cats (9w, first written as 9s) are planned and shelved** (owner: "shelve them like the dogs milestones"). Nobody starts them until the owner asks.

## 2026-12-24 · 11: the art pass
- **Doors open on every building that has one, except the animals'.** A building whose yard blocks its door gets its props moved, not its door left shut; `test/doors.test.ts` holds new buildings to it.
- **A hired squad's flag is its company's,** like its shields (9l). The town's own flags use the finer drawings.

## 2026-12-24 · 10: saves
- **Five slots, one autosave each** (owner). Each town has one save, always the newest, so there is no loading an earlier moment after a lost raid.
- **IndexedDB, not localStorage:** a new town is already 1 MB of JSON, and five grown ones would not fit.
- **Saved when the page is hidden as well as each season:** closing the tab would otherwise lose up to a season.
- **The difficulty is only its name** (owner), with no explanation beside it.

## 2026-12-24 · 10: the look, menus and controls
- **Inked paper** (owner, from three pictures), over torn parchment and oak. Every box takes its edge from one shared picture, so a new panel gets the look by using the shared classes.
- **Changed keys are translated at the door.** The game's code keeps the usual keys and only `keys.ts` knows what the player pressed, so no feature has to look a key up.
- **Turning pixelation off is the player's choice, and off isn't recommended to anyone.** It cost almost nothing on the PC but draws four times the pixels, and the Neo's chip hasn't been measured.
- **The frame-rate readout is off by default,** because it's a tool and not part of the game.

## 2026-12-24 · 10a: tooltips and help
- Owner: tooltips on hover after a short wait, help as short pages from a list, costs and needs but no damage or day figures.
- One widget shows any element's `title`, so panels keep setting `title` and no panel needs its own tooltip code.

## 2026-12-24 · 9q: work clothes
- **Unshelved and built.** Seven trades (hunter, fisher, forge workers, miner and quarryman, baker and miller, priest, herder), one man's and one woman's body each (owner: "One man one women, you can gender code certain jobs like hunter"). The full set on all 12 bodies would have been 84 models. So a trade's face shape and beard come with its clothes; skin, hair colour, sex and size stay the villager's own.
- **Who gets a job didn't change:** the two cuts differ by sex, but the sim still doesn't know or choose by it.
- **Worn all day, in the trade's own fixed dyes,** never the noble house's: a job has to look the same in every town.

## 2026-12-24 · 11a: lighting
- **Owner's picks:** same pixels with richer light; nights a little darker with warm streets; all four effect groups matter; costly effects on High only.
- **The effects work on the finished 640×400 picture,** not in each material: they cost under 1 ms and reach every model. The smooth look draws at full resolution, so it only has them on High.
- **Low has none of them,** so it stays as fast as before; it still gets the new colours by the hour.

## 2026-12-24 · 12: sound
- **Music after all** (owner: "Quiet lute and drums", "heraldry music on the main menu"): horns and drums on the title, one lute piece a season, war drums while raiders come. A season's piece plays once, then leaves about a minute or two of quiet.
- **Nothing high or synthy** (owner). Sounds are worked out from what vibrates (strings, struck timber and steel, a horn's air), not from bare oscillators, and `test/audio.test.ts` fails on a whistle or too much above 3 kHz. For the same reason the birds are pigeons, cuckoos, rooks and owls: no songbirds, no crickets. Nobody cries out alone, only in crowds: one made-up voice sounds false.
- **If they don't sound right, outside generators are next** (owner: "but try here first").
- **Drawn as plain numbers in a background worker,** not with WebAudio's own parts: the game never waits, and tools and tests get the very samples it plays.
- **Loudness is set by measurement** in `bank.ts`: combat over building over the land, music under all of it.

## 2026-12-24 · 12: recorded music and battle sounds
- **The owner heard the drawn version** and had the menu music, town music and raid redone ("Use outside tools if you have to"), and asked for crickets and songbirds. All of those now come from CC0 recordings; this replaces "horns and drums on the title, one lute piece a season" and "no songbirds, no crickets" above. The land, the town's work and small signals stay drawn in code: no complaint about them.
- **One composer for all the music** (RandomMind), so the pieces belong together: King's Feast on the menu (owner's pick); The Bard's Tale in spring, Market Day and Minstrel Dance in summer, Harvest Season in autumn, The Old Tower Inn and Exploration in winter, Battle in raids.
- **Steel is kept dull:** two knife packs were left out (97% of them is above 3 kHz), and the importer keeps the blows that ring least.
- **Music streams** from its own files and is fetched only when it plays; the other recordings are one 1.9 MB file.

## 2026-12-24 · 13: optimization
- **Auto graphics is the default** (owner). It judges 4 s at a time, steps a level down when 15% of frames come late, and tries a level up after 24 clean seconds with no raid on. A level that failed is tried again after 5 minutes, then 10. Picking a level by hand turns it off.
- **Nothing looks simpler.** Owner: "Far things first, then ask me again on whatever it takes". Everything gained came from not doing work twice.
- **The ground is patched, not repainted.** Only the season, the roads and the keep mark it, so another building changes just the grass on its tiles. The next season's ground and hills are painted a row at a time while this one lasts.
- **Work after a change is spread:** the woods follow a building 6 frames later, the yard props 12, never in neighbouring frames.

## 2026-12-24 · 14: ship
- **The credits are short, on purpose** (owner: "Don't be overzealous with the credits"): Case and Claude, RandomMind (music), Quaternius (rigging and animals). Everything is CC0, so none has to be shown; `CREDITS.md` has every row. A CC-BY asset would need a line here.
- **"0.9 beta" is in the bottom right corner of every screen** (owner).
- **playlanternfall.web.app,** in its own Firebase project: lanternfall.web.app is someone else's game of the same name. The owner floated "lanternfalls"; that is one letter from the other game, so "play" was chosen. The game keeps its name for now (owner: "let's not rename the full thing right now").
- **People play from here on,** so saves are migrated again. GitHub Pages stays up as a spare; towns don't move between the two addresses.
- **Nothing but `/assets/` is cached without asking:** the other files keep their names between versions, and new code with old sounds or models would break.

## 2026-12-27 · Planning after the beta: 15 to 23 and 13b
The owner's list since 2026-12-24, sorted by the code it touches. Order (owner): bugs and quick wins, roads and building, animations, looks, optimization, then the reviewers.
- **The forester plants on any land you own,** not only in forest regions. A camp's one region is never forest, so he could never work early.
- **People needed: hall 8, manor 16, keep 30.** 12, 30 and 60 were picked first and dropped: Normal bot towns had about 13 to 16 people after year 1 and 40 after year 4 (`milestones/9l-fix-and-balance.md`).
- **A road must reach the main building** before anything can be placed on it. One cut later only warns: buildings keep working, so a raid can't stop a town by breaking a road.
- **Only gates and walls go over a road.** This replaces "Dropping a building onto a road still replaces those tiles" (2026-12-21).
- **Unpaid sites wait in a line, oldest first,** each paid in full. Not bit by bit: one big site could starve the rest.
- **The bow joins the starting kit;** the smithy stops selling it.
- **The hatchet is new work for the general,** and he carries the logs, as with deer and fish.
- **Font and flag maker:** pictures first, then the owner picks.
- **13b may change the look in three ways** (owner): shadows of still things kept and reused, shadows only near the camera, simpler far buildings and props.
- **The reviewers come after the fixes,** so they don't list what is already planned.
- **One small bot-town run, at the end of 18,** is an exception to "no year-runner in ordinary milestones": three milestones change what a town needs to grow.

## 2026-12-27 · 15: rules and bugs
Question round: the owner answered "A for all three".
- **A picked bush grows back each spring,** all at once. A bush nobody touched keeps its berries through the winter.
- **An over-hunted herd moves to other woods nearby.** Over-hunted is below half its size, the share a hunting hut leaves by itself, so only "take all" and the general's bow can drive one off. It picks woods out of every hut's reach if there are any; with no woods it can walk to, it stays.
- **Shot at, a herd bolts and then comes back to its place.** Herds no longer wander.
- **The forester plants on any free ground you own.** His other rules stand: spacing, deposits, camps, roads.
- **People are the last thing asked for** when raising the main building, after wood, stone and gold, so the button names what is missing first. The number stands in its price from the start.
- **Saves from before 15 are dropped** (`OLDEST` 45): those towns have no bow and could no longer buy one. Allowed until 1.0.
- **Glows are laid over the land, not tilted to it.** Each was one flat disc at the height of its middle, so a slope buried half and left half in the air. A tilted disc still cuts through a bend or a building's bank. A grid of the land's own tiles, lifted in the shader, lies on it everywhere.
- **The questions come first, on Duet too** (owner). This replaces "Duet uses the recommended answers": multiple choice, the recommended answer first, wait, then build without stopping.

## 2026-12-27 · 16: UI fixes
Question round: the owner answered "A for all four".
- **Homeless means no bed,** in the houses or the main building, so a new camp shows nobody. In red in the people line, only while there are some.
- **A weapon he doesn't own has no slot, and its number stays free:** the bow is always 4, so the keys don't move when he buys a mace. Gray now means only "yours, but not usable here".
- **A ruler's story is one sentence,** and the walls stand under a line of their own.
- **Panels make room for each other in CSS (`:has`),** not in code: the side panels move for an event's tag, a warlord's and the captive general's card.

## 2026-12-27 · 21: the look of the menus
- **Owner's picks, from pictures:** Grenze Gotisch with Grenze (over Almendra, IM Fell English with Alegreya, and the old Palatino), the crest in fine pixels (over cut paper), a lantern on an inked line for the sliders (over a wax seal and a shield on a sword), a paper town going up while the land is made (over the flag on its pole and a string of lanterns).
- **The fonts are bundled** (three files, 121 KB, Open Font License, not CC0: the licence ships in `public/licenses/`). Before, the page used whatever the computer had, so a Mac and a PC showed different fonts and text widths.
- **Every crest in the menus is pixelated,** not only the flag maker's, since one function draws them all. The crest in the town is unchanged.
- **The loading scene moves by CSS `transform` and `opacity` only,** because making the land holds up the page's script in one go (about 5 s here, 27 s at 4× slowdown). It also shows when a saved town opens, which waits as long.

## 2026-12-27 · 22: more graphics settings
- **Shadows, Grass and trees, and Light effects sit beside Detail, each starting on "Same as Detail"** (owner). One the player sets stays put while Auto moves the rest. Adds to "One Low/Medium/High setting, not many sliders" (2026-12-14): the levels stay, the three are mixed over them (`mixQuality`).
- **Shadows can be off** (owner). It is the one setting with a clear gain here: about a third less time a draw at 4x CPU slowdown.
- **No Off for plants and no Low for light effects:** the woods are part of the game, and Low Detail has no light effects, so Low would be Off twice.

## 2026-12-27 · 17: roads
- **Owner, "A for all four":** a road takes the shortest way round buildings, water and cliffs; the second click lays it and the next piece starts there, until a right-click or Esc; a building lays its own missing piece up to 6 tiles, shown first; the door faces the road and Z turns it.
- **Through a wall only where round it is more than 6 tiles longer.** A gate costs wood and is a hole in the defence. A gate already there costs nothing extra, so roads use it. A road can't go through a tower or a house.
- **A corner joins two road tiles, but new roads are laid side to side.** Older towns have slanted roads that touch only at corners; without this every one of them would be cut.
- **A gate carries the road, open, shut or fallen,** and taking a gate off a road puts the road back. Else a raid would cut a town's roads by breaking a gate.
- **A fallen building may be rebuilt on a cut road.** The rule is for new buildings; rubble that can't be rebuilt would let a raid stop a town.
- **Dragging still lays one piece of road:** on a trackpad press, drag and let go is one movement, and it costs nothing to keep.
- **Z holds for one building.** The next faces its own road again. What needs no road (gates, lamps, wells) keeps its last turn, as before.
- Replaces "Dropping a building onto a road still replaces those tiles" (2026-12-21).

## 2026-12-27 · 18: placing and waiting
- **Owner, "A for all five":** the line of waiting sites holds back only other new sites; a waiting site is its see-through shape in gray with its place in the line over it; as many as you like may wait; a dragged wall waits too, as one place, paid piece by piece; every resource spot in view lights up, fainter on land you don't own.
- **While anything waits, a new site joins the end of the line,** even one the stores could pay for. Else cheap ones would keep passing a dear one, and it would never be paid.
- **No site can block the line for good:** a camp's stores hold more than any building costs. One whose ground is lost is dropped when its turn comes.
- **A waiting site is not a building:** it has a list of its own in the state, so the 18 files that ask about buildings never meet one. It keeps its ground from other sites; people walk over it, and raiders ignore it.
- **Its road is laid when it is placed** (gravel is free), and its door is settled then.
- **What can't wait:** engines, torches, braziers, lamps, fields, pastures, cobbles. They are small, or grow with use, and the owner asked for buildings.
- **Gray is darker for "will wait" than for "locked",** so the two aren't mixed up; the tool in hand stays red.
- **The bot mayor doesn't wait:** it builds what it can pay for, as before, so its towns compare with older runs.
- **The people numbers stay** (hall 8, manor 16, keep 30): 7 of 8 bot towns reached the keep within 4 years, with 15's, 17's and 18's rules together.

## 2026-12-27 · 19: placing and destroying
- **Owner, the recommended answer for all five:** a waiting site puffs when placed and drops when paid for; taken down it sinks, destroyed it breaks up; about 2 seconds; a cut tree lies 5 seconds and sinks; trees cleared for a building or road fall too.
- **A tree doesn't lie there while the woodcutter works on it.** In the sim it goes at his last blow, when he already has his logs. Felling it earlier would show a tree down that a raid could still leave standing.
- **What starts an effect is a difference between two looks at the state,** in one place (`falling.ts`) for both the picture and the sound, so a thud comes when the thing lands. No new events in the sim.
- **Broken or taken down is read from the building's hp:** only what was beaten or burnt down has none left.
- **A falling building is drawn in the pieces it stood in, moved by a shader.** Its copies are made ready ahead, one model every few frames: made as it fell they cost 30 to 50 ms.
- **The fallen main building leaves rubble in the picture only.** The game is over by then.

## 2026-12-27 · 20: the general's hatchet
- **Owner:** about 6 blows, 5 seconds; he carries the whole tree at once (9 to 16 wood); any tree he can walk to, on unclaimed land too; logs left lying are fetched by a woodcutter (not the recommended answer, which was that they wait for him).
- **Felled logs always lie on the ground first,** the same pile whether he felled them or set them down, so wood is counted once and woodcutters need one rule.
- **Woodcutters go 45 tiles for logs, against 12 for a tree,** and not into a bandit camp's land: far enough to be useful, near enough to be home by dark.

## 2026-12-27 · 13b: more optimization, part 1
- **Shadows of still things are kept, not drawn again** (owner's OK). Whatever hasn't changed for 40 frames counts as still, found by itself, so new models need no marking; only shapes moved by their shader with a shadow material of their own (people) always count as moving.
- **Moving shadows every other frame: Low only, and never where it shows** (owner: "Do it in things that won't show, so maybe not slow runners, and only on low"). Far people may step every other frame (owner).
- **No batching of people or buildings:** 56 fewer draw calls saved 0.3 ms a frame, so the time is in people and the sim, not in the number of draw calls.

## 2026-12-27 · 13b: more optimization, part 2
- **Moving shadows stay redrawn every frame, on Low too.** Skipping every second one saved at most 0.6 ms, and the owner doesn't want flicker ("Not never for runners, just I don't like the flickering"). Replaces the rule in part 1.
- **Far people step every other frame** only where the slip is under a pixel, never people who carry, ride or work an engine: what hangs on them would lag behind.
- **A graphics level changes a moment after the click,** when its shaders are ready, instead of freezing the game for 3 seconds.
- **The sim's cost of placing a house stays:** it is spread thin, and doing it early would only slow loading.
- **Simpler far buildings, more culling and mesh quantization were not built:** they mostly help the graphics chip, so they wait for a real MacBook Neo.

## 2026-12-27 · Planning after the reviewers: 24 to 35
The owner picked from the three reviewers' lists (`milestones/23-three-reviewers.md`), then: "Do your picks and write the milestones". Order: warnings and comfort, the opening, land and raids, sieges, warlords, the ending.
- **The opening is a cutscene, not a playable last stand** (owner's idea), in cut paper: lighter on a weak laptop than a 3D siege, and in the founding animation's style.
- **Demolishing asks for a second click** (owner), without an undo.
- **Of the varied sieges only the two camps:** they balance the night sortie, which makes sieges easier.
- **Left out: house bonuses that change a rule.** Hard to balance, and they would replace the bonuses the owner accepted.
- **Left out for now: one special thing per region.** Big; it waits until lost land and plunder make land matter more.
- **No after-battle report,** as on 2026-12-21. The town's story comes once, at the end.
- **Warlords' bands will start outside held land** (28). This changes the 60-tile start from 7f and 8c, which was made for a camp with one region.
- **Small balance checks,** at the end of 29, 32 and 33, are exceptions to "no bot-town runs in ordinary milestones": 28 and 29 change what a raid costs, 31 and 32 how hard a siege is, 33 what one strong man does to a raid.

## 2026-12-27 · 27: the opening
- **Owner's picks, from six drawn pictures:** the story and look as drawn; it plays after the crest is chosen, so the general plants the player's own flag; one short line of words under each picture; only the first morning is drawn brighter (dawns after it keep 11a's gold).
- **"First town" means no saved town and not seen in this browser.** A browser that keeps nothing would show it every time, so there it only plays from the title screen.
- **The general is the one red figure in every picture,** so he is found at a glance.
- **The first morning's light runs from 09:00 to 11:00 while the clock goes from 06:00 to 11:00,** so it meets the real hour without a jump. The sim's clock, work and sounds are untouched.
- **The first view pulls back from 24 m to 40 m in 12 seconds,** and any touch of the camera ends it. With "reduce motion" on, the camera and the pictures stay still.
- **No narrator** (owner, 2026-12-27): the words on the screen, music and sounds carry it.
- **Warlords in person: the full version** (owner, after a smaller one was offered): "make sure it's not too easy, and have him in a dungeon with the paper art. If you hold them too long they escape." So beating him scatters only part of his band, a raid he leads must not be easier than one without him, and holding him buys time instead of ending him.

## 2026-12-27 · 24: warnings and quick fixes
- **Owner: "A for all five":** raiders whose target you demolish go for the nearest building in that region, else the main building; 1× when a band is spotted and when the main building is first hit, with a switch; Backspace goes home and back; no extra health for the main building; Duet may read the private skills repo.
- **"They brought it down" means one of the band stood within 20 m, or they have a catapult.** Watching who struck the last blow would miss a building lost to a fire they lit.
- **One alarm per attack:** it sounds again only after 60 seconds without a blow. The banner says it, so there is no message as well.
- **The slowdown belongs to the player's speed, not the rules:** the same seed gives the same town with it on or off.
- **The build tabs stay above the tools, in the middle.** The bar's width still follows the open tab; a bar as wide as the Walls tab everywhere would cover more of the land.

## 2026-12-27 · 30: the general finds the fight
- **He steps out at once at a chosen squad or a manned gate** (owner), raiders near or not. Only when he was inside: walking home, he is taken up where he is, so F can't lift him out of a fight.
- **The compass marks only the nearest band, with metres, and stands where the goods were** (owner): in first person the goods bar is hidden.
- **N turns his head to the nearest band** (owner). It is a key of its own in the settings ("Turn to the raiders").
- **A band nobody has seen is never marked, faced or cleared of fog;** a farther one that was seen is shown instead, which gives nothing away.
- **The lifted fog is drawing only:** the land stays undiscovered.

## 2026-12-27 · 31: the night before the assault
- **Owner: A to all four:** his torch does it, E held 3 seconds, a guard who sees him shouts and the camp is up a few seconds later, and a small eye below the crosshair shows whether he can be seen.
- **A guard sees light ahead of him, or anything very close.** With sight all round, some guard would always see a torch at any engine; with a back to him there is a moment to pick.
- **The torch comes out by itself while E is held,** so there is one key to learn; its light still gives him away.
- **They lie in real places, not only in the drawing,** so what he walks round is what the rules know. They get up at 05:00, six hours before the assault, and it goes as before.
- **Soldiers near, or any blow, wake the camp at once:** the night helps one man, not an army.
- **Only a camped siege's engines, by night:** burning rams in three seconds in the middle of an assault would undo the siege.

## 2026-12-27 · 32: two camps
- **Owner: A to all four:** some winters from year 3 (about every second, by the town's seed) and always the Great Siege; about 60 and 40; both attack at once; about 24 games on Normal.
- **Built before 28 and 29, not after** (owner, 2026-12-27), beside 25 on Duet. 28 and 29 start from its `raids.ts`.
- **Two raids tied together, not one raid with two places:** the camp, its night, its engines and its drawing already belonged to a raid. What counts a siege counts both: it is won, and adds one to the raids survived, when both are beaten. Each camp breaks on its own losses.
- **The first side is drawn as before; if no way in lies a quarter turn from it, another pair is drawn.** On 60 seeds tried the land always had a pair. With none there is one camp.
- **The sides are named as the camps lie round the main building,** not by the map edge the men set out from, so the horn points where the camp will be.
- **An odd ram goes to the smaller camp,** so it always has a way in; siege towers and trebuchets stay with the bigger one. A warlord's men stay together in one camp.
- **Without scouts the second camp is announced when it is pitched, but not where:** a surprise, not a trap.
- **The siege check plays each town once and then branches,** with and without the second camp, because the same town compared with itself says more than loose games.

## 2026-12-27 · 25: workers, houses and demolishing
- **Owner: "A for all four":** the numbers you set are filled first and the workplaces on automatic go short, with a warning when the farms do; houses are picked by dragging a box; an order builds up as many as the stores can pay for, nearest the main building first, and says how many are left; the stuck list holds only what you can put right.
- **A number you set has a mark of its own (`Building.set`).** Without it, "2, as always" and "2, because I say so" look the same. The bot and the old `staff` order set no mark, so their towns fill as before.
- **The second click counts for every finished building,** walls and lamp posts too, within 4 seconds and on the same one. A building being built up or enlarged counts as finished.
- **Farms go short only when hands you set elsewhere are why.** Too few people, or winter, is no reason for that warning.
- **A house too dear for what is left is passed over and the next one tried,** so stone running out doesn't stop the huts that need less of it.
- **The stuck list also names a farm without a field, a byre without a pasture and a forester without free ground:** only the player can put those right. A place set to 0 is left out, because that was the player's wish.
- **Red by the build bar is for problems only** (owner: "Fix color, then merge"). Red is the default there, so a new message can't lose its warning by being forgotten; the tool marks the harmless ones.

## 2026-12-27 · 28: land worth holding
- **Owner: "A for all":** in a lost region only the places where people work stop and fall to ruin, and houses, storehouses, walls and towers stay the town's; builders put the ruins up again for half the price; taking the region back costs a usual outpost; raiders come at the same hour as before and set out earlier, with the horn earlier by the same time.
- **The season is three days from the loss, not the calendar's next season,** so losing land on the last day of autumn isn't a harder blow than on the first.
- **Taking down your own outpost counts as losing the region.** Otherwise it would be the way round the rule. The pointer says so before the second click.
- **A band comes out off held land, outside closed walls and out of sight of every building,** never nearer than before 28. If the town holds the whole edge of the map, it comes over the edge.
- **The side is chosen once, about two and a half days ahead, and the march measured then.** The horn, the clock and the band use the same plan. If the town grows in between, the band still sets out from where it then has to, and may be a little late.
- **A march is never planned longer than a day and a half.** The longest seen on 20 lands was 0.8 of a day.
- **While a band is still on its way the town goes on working;** people go indoors when it comes in sight or its hour has come. Otherwise a bigger town would lose half a day's work to every raid.
- **A band with engines walks at their pace until its hour,** so it arrives together.
- **Balance is left for 29's check.** Nothing was tuned here.

## 2026-12-27 · 26: messages and safer saves
- **Owner: 1A, 2A, 3A, 4A:** an older tab may open the newer town or keep its own in an empty place, never write over; a town file with all five places full asks which to replace, and asks again; files are saved from the towns' page and the pause menu; repeats count up on the screen too.
- **Repeats are merged when shown, never in the state,** because the sounds and the slow-down read every message.
- **A town file is plain, unpacked `.json`,** about 1 MB, so that there is no odd format for a school network to refuse. Not tried there yet.
- **`SIM_VERSION` 54, not 53:** 28 was merged first and has 53. A town kept on 26's own branch is 53 without 28's fields, so 26's step gives it those as well.

## 2026-12-28 · 29: plunder and captives
- **Owner: 1A, 2B, 3C, 4A:** 24 raids in 12 lands for the check; 10 a man and up to half of any one good; captives wait while the camp stands and can also be bought back; they take on their way out, and a beaten band takes nothing.
- **Half is counted from what the town had when the taking began,** for the whole raid, so ten men can't each take half of what is left.
- **One person costs a third of the general's ransom,** one at a time and not during a raid, so storming the camp stays the better way when many are held.
- **Gold and the main building's own store are safe.** A town that loses a raid can always buy, build and eat something the next day.
- **A captive leaves the list of units,** so nothing in the town counts, feeds, hires or draws them by accident; only the beds know they are coming back.
- **Raiders kill the men they meet and tie up the women** (owner, 2026-12-28, after the first check showed nobody was ever caught): "Change then merge, they kill some and capture others", then "They kill the men and capture the women unless that’s unbalanced". It isn't: 24 villagers killed in 24 raids before 28 and 29, 24 after; the second winter's siege costs a little more, 31 before and 39 after in 12 towns; no town lost. An even random split was the fallback.
- **A woman tied up stays where she was caught, unguarded, till the band leaves.** Her captor fights on. Bring him down, break the band or get to her, and she is free. Past two a raid the others are let go.
- **The check changed no number.** No town was lost either way. 17 women were caught in 48 raids and sieges and all got free: a defended town shoots the captor first.

## 2026-12-27 · 33: warlords in person, the rules
- **Owner: 1B, 2A, 3A, 4A:** held about half a year; his next raid after an escape is bigger; the dungeon is under the manor; about 24 raids for the check.
- **He is one man more than his band would have had,** with two of its axes as guards. In the Great Siege he takes the place of four of his ten men, so that siege keeps its strength without a balance run.
- **He leads from year 2 on.** The first year's bands are 4 to 7 men; he would double them.
- **The general need not strike the last blow:** a blow in the last 10 seconds is enough, or his own squads would keep stealing the prize.
- **Without the general he isn't killed or caught:** his men drag him off and he is laid up for a season. His raids still come, without him.
- **While he is held his turn is a small band of the wild,** as when he is beaten, so the game never goes quiet. In the Great Siege his men come without him: only taking his stronghold keeps them away.
- **Freed for a truce he keeps his word twice as well** as for a paid one: half the chance to break it.

## 2026-12-27 · 34, session 1: the warlords' looks and the duel
- **Owner:** tools of terror, built in code; two blows with one twist each; the Red Rider mounted in raids; bigger and in his flag's colours, with nothing drawn over the world.
- **He keeps a guard.** With two blows alone he died in 5 seconds to a player who only swung. Now a blade does a quarter of its damage unless he has just struck, is open or staggers, so you have to wait for your moment.
- **A heavy blow is aimed a third of a second before it lands** and doesn't turn after that: stepping round it always works, backing off in a line doesn't always.
- **Light weapons can't hold him in a stagger.** The mace did, and he never got a blow in.
- **Mashing with a bought mace or axe still beats some of them.** The weapon was paid for; the Hammer can't be beaten that way.
- **Thrown, the Red Rider's horse is killed,** as the general's is. A loose horse would need its own behaviour.
- **His body loads only when he can be met,** so a player who never meets one doesn't download it.

## 2026-12-27 · 34, session 2: the card and the dungeon
- **Owner:** the page opens once when he is taken, then from a button on the main building's panel; the sample cell as shown.
- **The page waits for the raid's end and for you to leave first person.** It pauses the game, and nobody can come for him before the raid is over.
- **Bound before the gate on the first page, behind bars after:** the two pages look different, and it fits a town with no dungeon.
- **The pictures are drawn once onto a canvas.** A hundred filtered papers take about 0.4 s, too slow to draw again while they move.

## 2026-12-27 · 35: the town's story
- **Owner:** pages you click through, from a button on the end screen, won or lost; the picture to save is a paper sheet; worded like a chronicle. The sample page as shown.
- **Bands that are here at the same time make one night,** called after the biggest of them. Its hour is when the first loss fell, not when the band set out.
- **The night the town falls isn't the "worst night".** The last page tells that one, so the second page keeps the worst before it.
- **A death by fever during a raid isn't the raiders'.** Land lost for too long isn't either.
- **The pictures follow the facts:** season, hour, whose men, how many fires, the general's weapon, timber walls for a camp or a hall. The gate is drawn broken whenever a building or wall was lost, also if the raiders got in another way.
- **Only the valley's own three warlords** are on the wall, never the fourth.
