# Lanternfall: game design

Working name, chosen 2026-12-13. Planning session on Opus 5.5. Every answer behind this doc is in `DECISIONS.md`.

## Pitch

A medieval frontier town in a valley. In spring and summer you farm, build and claim the land around you. When the scouts' horn sounds, raiders come out of the wild, by day or by night, and hit the edge of your land. In winter a siege army arrives with rams, ladders and catapults. You command from above, moving squads and manning the walls. When it gets desperate, you drop into your general in first person, sword and shield or bow in hand, and fight on the walls you built.

## What makes it fun (the two payoffs)

The owner picked two (answer "one and four"):
1. **The siege hits your walls.** You find out whether your town was built well. Walls, gates and towers you placed get tested, breached and held.
2. **Conquering land.** You push your frontier out region by region, clearing bandit camps and claiming the valley. Version 1 gets this from claiming regions. A full Conquest mode (attacking rival towns) comes later as its own mode.

Everything else (economy, army, the general) serves these two.

**The hook no similar game has:** switching mid-siege from the overhead commander view into first person as your general, on your own walls.

Feel references, for feel only (Lanternfall is original): the town-building calm of a slower city builder with a simpler economy, the wall defence of a castle-siege game, and a first-person battle you can drop into.

## Who, where, how long

- **Players:** the owner and classmates, solo.
- **Target device:** the school's **MacBook Neo** laptops, arriving "soon" (Apple A18 Pro, 6-core CPU, 5-core GPU, 8 GB memory, 13" 2408×1506 screen; [Apple spec page](https://www.apple.com/ph/macbook-neo/specs/)). It's a browser game. Until real Neos arrive, measure on the PC stand-in profile (see Hard limits).
- **Session:** long saved towns. One town grows over several hours across many sittings, with autosave.

## The game (version 1 = Siege mode)

### Map: one town, a ring of regions (Concept A)
- One valley map with **about 16 regions** (forest, hills, quarry, ore hills, river meadow, fields...). Your **keep** is in the middle region.
- **Re-scoped 2026-12-14 after M6** (owner: the regions, the start and the map are all too small): a **768 m valley** (384×384 tiles), regions about 180 m across, **generated land first** (mountains, ridges, a river with fords, valley floors), with region borders following the land. You **start with the keep's region plus 2 neighbours claimed**. **Fog of war** hides regions you haven't explored until they border your land or the general walks in; once revealed they stay revealed. Built in 6b–6d.
- Beyond the map edges is **the wild**. Raiders come from there and from **bandit camps** inside unclaimed regions.
- **Claim a region:** clear its bandit camp (if it has one), then build an **outpost** there (costs resources).
- **The frontier rule (owner's own rule):** a claimed region that borders unclaimed land or the wild is **frontier**. **Raids only target frontier regions.** Claimed land behind the frontier is safe, so you never worry about raids there. The outermost regions stay frontier for good, so walls and forts go there.

### Time: seasons plus day and night
- Real-time, pausable, at 1×, 2× and 3× in the overhead view; 1× in first person.
- **Year cycle:** spring and summer for building and farming; autumn brings the harvest and most raids; winter brings the year's **siege** while the town eats its stores.
- **Day and night cycle.** **Raids can come by day or by night** (owner, 2026-12-13). Small raider bands can strike at any time of day, mostly in autumn. The big winter siege is the dramatic set piece.
  - *Suggestion, not decided:* day raids are spotted further out by watchtowers and scouts; night raids show only as torches until they're close. That makes towers and lit walls worth building.
- **Warning:** scouts or watchtowers spot raiders before they arrive. The horn sounds, and the camera can jump to them.
- **Escalation:** raids and sieges grow each year. **Win:** survive the **Great Siege** (around year 8–10, to be tuned). **Lose:** the keep falls.

### Economy (a simpler town economy)
- About **6 resources:** wood, stone, food, iron, weapons (and armour), gold.
- **Villagers** come from houses and work at buildings. You assign workers per building, not per person.
- Two or three short chains, for example: ore mine → smelter (iron) → smithy (weapons) → barracks; fields → granary (food); forest → woodcutter (wood, firewood in winter).
- Seasons matter: fields only grow in spring and summer; winter eats food and firewood.
- No micro-managing families or individual needs.

### Defence
- **Walls in segments** (wooden palisade, later stone), **gates** and **towers** (archer tower first).
- **Breaches happen by section:** every segment and gate has health. Rams smash gates; ladders and siege towers climb walls; catapults break segments. Repair breached segments between fights (builders, wood or stone).
- Not in v1: walls that crumble block by block wherever they're hit.

### Army
- **Barracks** train **squads of 10–20** (v1: spearmen, sword-and-shield, archers). Squads need weapons and armour from the economy, plus food upkeep.
- **Orders, given per squad:** move, hold, charge, man the walls, guard a gate. Squads also march out to clear bandit camps and take regions.
- Not in v1: selecting individual units.

### The general (first person)
- **Switch in during sieges** (and raids), then back out to the overhead view.
- **Weapons:** **sword or axe with a shield, plus a bow, with a swap** between them. Melee is click to swing and hold to block; the bow is draw and release.
- If the general falls, you're back in the overhead view and the general respawns at the keep after a delay.
- The general is a normal unit in the simulation that takes the player's inputs (the "bots press the same buttons" rule), so switching in and out is just a change of camera and input.

### Look and mood
- **Mood: cozy, then tense.** Warm, peaceful farming seasons, then a horn, torches on the horizon and a desperate fight on the walls.
- **Art style: pixelated 3D, fine pixels** (owner's pick after M3, 2026-12-13): the low-poly scene drawn at 2.5 CSS px per pixel, colour steps and depth outlines. Raiders should be **darker and less cartoon** than KayKit's barbarian. The looks M3 compared:
  - **Pixelated 3D:** low-resolution render, chunky pixels, a limited palette. A plus for performance: drawing at low resolution and scaling up with sharp pixels avoids filling the Neo's 2408×1506 screen with a 5-core GPU.
  - **Voxel:** built from small cubes.
  - **Clean low-poly:** flat-shaded, no pixel effect.
- **Camera:** orbit, pan and zoom from high overhead down to street level; first person as the general.
- **Sound:** synthesized in code (ambience by season, horn, combat, crowd).

## Hard limits

- **Browser game:** TypeScript, Vite, Three.js. Hosted on Firebase. Every asset bundled with the game (GitHub and many sites are blocked on the school network).
- **60 fps on a MacBook Neo**, in the browser the school uses. Not known yet (owner, M3): measured in Chrome on the stand-in; Safari gets tested on a real Neo.
- **Stand-in profile until real Neos arrive:** production build on the PC, Chrome DevTools at 4× CPU slowdown, a 1280×800 window at device pixel ratio 2. Re-measure on a real Neo when they arrive (owner playtest).
- **Crowd budget (M3):** **500 animated units on screen** (raiders, soldiers and villagers together) in any look with crowd shadows on; the pixelated looks have room to about 1,000. Based on PC GPU time × ~6–10 for the Neo's GPU (TFLOPS figures from spec sites disagree), so 500 is a cautious guess until real Neos, not a measured limit; CPU is not the limit (2.3 ms of JS at 2,000 units, 4× slowdown). Levers: a ~1,500-triangle distance version of each character (5,300 now), crowd shadows off far away or on low quality. Numbers: `milestones/3-look-and-crowd.md`.
- **Pure, seeded simulation:** fixed tick, plain-JSON state, no `Math.random`, `Date.now` or DOM, enforced by a test. Saves are the versioned simulation state.
- **No accounts, no online play in v1.** Art built in code or CC0; synthesized sound.

## Out of scope for version 1

- Conquest mode (attacking rival towns on a bigger map). It gets its own planning session after v1.
- Multiplayer of any kind.
- Fully destructible walls and buildings.
- Commanding individual units.
- Phones and tablets.

## Risks (each gets an early spike)

| # | Risk | Why it could sink the game | Spike |
|---|---|---|---|
| 1 | **Crowds pathing around walls the player builds**, which change when breached | This genre isn't in the reuse catalog; Saltline's `nav.js` paths one FPS player hull. Hundreds of units need shared paths: **flow fields** (a cost field → a Dijkstra/integration field → a direction per tile), rebuilt when a segment breaks. Walls count as "costly but passable", so attackers choose between breaching and walking around. | M2 |
| 2 | **Crowd rendering and the look on a Neo** | Hundreds of animated soldiers, a town, and a high-resolution screen on a 5-core GPU. The art style isn't chosen. | M3 |
| 3 | **First-person melee feel** (sword or axe, shield, bow swap) | The hardest thing to make feel good; Claude can't feel it. | M4 |
| 4 | **Overhead ↔ general switch on one simulation** | Camera, input and time-speed rules change mid-siege. | Built into M1's architecture, tested in M4 |
| 5 | **Economy and season balance over a long town** | A town that starves or snowballs only shows up after hours. | Headless year-runner in M5, balance runs in M8 |
| 6 | **Save format for long towns** | A save that breaks after an update loses hours of play. | Versioned JSON state from M1; migrations with tests in M10 |

## Milestones

One milestone = one fresh session under about 300K context, ending in a check the session can run plus a named owner playtest. Each gets its notes file (`milestones/<n>-<name>.md`) when it's next. Flags follow `game-design` `workflow.md` section 3a: **☁ cloud** = Duet can build it (checked headlessly), **☁ build, 🖥 check** = Duet builds it and the PC session plays and tunes it before merging, **🖥 PC only** = needs a browser, a GPU, speakers or the owner's hands.

| # | Milestone | Done when | Model | Where |
|---|---|---|---|---|
| 1 ✅ | **Greybox core loop:** flat valley, keep, grid build (house, woodcutter, quarry, wall segment, gate, archer tower), villagers carry wood and stone, one season and day/night cycle, raiders by day and night that path to the keep, hit a wall segment and get shot by archers. Real overhead camera. Base pieces copied in. | Tests pass (incl. sim purity); headless run of one raid is deterministic over seeds; plays in the browser at 60 fps on the stand-in. Owner playtest: build a wall, survive one day raid and one night raid. | Opus 5.5 high | 🖥 PC only |
| 2 ✅ | **Spike: siege pathing.** Flow fields over the town grid, walls and gates as costly-but-breakable, rebuilt on breach; rams target gates, others pick the cheapest way in. | Headless siege check: N attackers vs 3 wall layouts, each reaches the keep or breaches where expected; rebuild time on breach under budget; numbers in notes. | Opus 5.5 high | ☁ Duet, branch `m2-siege-pathing` (PR 1, merged and reviewed 2026-12-13) |
| 3 ✅ | **Spike: the look and the crowd.** Same greybox scene in 2–3 styles (pixelated 3D, voxel, low-poly) with animated CC0 soldiers (instanced), frame times measured for each on the stand-in; find out which browser the school Macs use. | A table of frame time against unit count per style; screenshots at Neo size; the crowd budget written into this doc. **Owner picks the style.** | Opus 5.5 high | 🖥 PC only (done 2026-12-13; owner picked **pixelated, fine**) |
| 3b ✅ | **A darker, less cartoon cast:** Quaternius realistic characters plus the Universal Animation Library (CC0, Claude downloaded them), baked into the M3 crowd format; dark raiders, steel knights, plain villagers. Grew at the start to include a code-built city, gear, forest, props and ground (owner's instruction). | Bake checked against three's SkinnedMesh; crowd bench no worse than M3; new pixel-fine shots. Owner playtest: raiders dark and menacing enough? | Opus 5.5 high | 🖥 PC only (`milestones/3b-cast.md`; done 2026-12-13, owner playtest pending) |
| 3c ✅ | **Polish after M3b (owner's asks):** slightly less pixelated (pixel-fine 2.5 → 2, more colour steps), torches held in the raider's hand (a baked torch-bearer variant), and a more natural world in the feel of Manor Lords (tone mapping, sky and haze, rolling wooded hills, meadow ground). Round 2 (owner's feedback): valley relief with footings, groves and rocky patches in the valley, five tree kinds, buildings clear trees, roads (sim, save v3) that villagers prefer. Round 3 (owner's asks): timber-framed houses, detailed stone walls with piers, trees by season, layered crowns, grass, wildflowers, ferns and wind. Round 4: a Low/Medium/High graphics setting, town yard props, forest floor (logs, branches, mushrooms, mossy rocks). | Tests, build and raid hashes unchanged; pixel-fine bench at 500 under 0.58 ms; new shots and QA. Owner playtest: pixel size, torches, natural feel. | Opus 5.5 high | ☁ build, 🖥 check: Duet, branch `m3c-polish` (`milestones/3c-polish.md`), PR 2 merged 2026-12-14; round 4 PR 3 merged; M4 ran the Low/Medium/High speed test (Medium stays the default; High misses 60) and the first-person look; the torch bake is done (4b; `public/units/raider-torch.bin` and `raider-scout-torch.bin`); the breeze, night and shot checks stay open in the notes. Round 5 (branch `m3c-light-motion`): real light from lanterns and torches (0/6/12 point lights by quality, ground pools for the rest), drawn units kept out of trees, props, buildings and each other, raiders walk instead of jog, jitter fixed (all render-only) |
| 4 ✅ | **Spike: the general.** First person in the greybox: sword or axe with shield, bow, swap; hit feedback; switch in and out of the overhead view mid-raid. | Plays at 60 fps; switching keeps the sim identical (state hash test). Owner playtest: fight 10 raiders with each weapon; report what feels floaty or unfair. | Opus 5.5 high | 🖥 PC only: built 2026-12-13 (`milestones/4-general.md`); 45 tests, raid outcomes unchanged; first person adds ~1.5–2 ms JS at 4×, 60 fps on the stand-in not confirmed (same edge as M3c Medium); owner playtest open. Followed by 4b and 4c (cast fixes) and 4d (general's weapons), merged 2026-12-14; their browser checks are open |
| 5 ✅ | **Economy v1:** six resources, villagers and jobs, the chains (ore → iron → weapons, fields → food, wood → firewood), seasons on farming and food use, storage. **Headless year-runner** with a scripted "bot mayor". Owner's asks (2026-12-14): **builders**: construction needs free workers; **resource nodes**: woodcutters fell nearby trees, quarries and mines need stone or ore deposits, nodes run out, felled trees give wood (trees become sim nodes); **storehouses and hauling**: villagers carry goods between work sites, stores and houses in carts that use the roads (M3c's roads, which villagers already prefer). | Year-runner over 20 seeds: the bot town survives 5 years without starving; resource curves charted. | Opus 5.5 high | ☁ build, 🖥 check: Duet, branch `claude/project-thread-1g4s2q` (`milestones/5-economy.md`), PR 5 merged 2026-12-14. Year runner 20/20 over 5 years with no one starving; save v5; raid outcomes unchanged. Open: owner playtest, fps with a grown town, look check in all seasons, a click-a-building workers panel |
| 6 ✅ | **Regions and territory:** valley generator with 10–14 regions, bandit camps, outposts and claiming, the frontier rule (raids target frontier only). **Top-down map render tool** first. Owner's ask (2026-12-14): groves, rock areas and resource nodes placed per region. | Map render PNG checked; frontier test cases pass; every generated valley's regions are reachable. The valley layout is picked from 2–3 sketches in the PC session that writes its notes. | Opus 5.5 high | ☁ cloud → 🖥 built on the PC at the owner's call (2026-12-14) |
| 6b ✅ | **Land first: the generator (owner, 2026-12-14: regions, start and map too small; "Include rivers and mountains").** A pure, seeded land generator in `src/sim` for a 768 m valley (384×384): one heightfield (north ridge and pass, mountain massifs, valley floors), a river carved from a seeded path with fords as explicit tiles, about 16 regions cut along the land (borders on ridges and rivers). `map-render` draws relief, river, fords, mountains and regions. The game keeps running on the old valley until 6c. | Topology picked from 2–3 sketches at the start. `map-render` checks pass over 40 seeds; PNGs for about 6 seeds approved by the owner; the generator's and the flow field's cost at 384² written down; tests pass and the game's raid hashes are unchanged. | Opus 5.5 high | 🖥 PC (`milestones/6b-land.md`): built 2026-12-14; owner chose "random and procedural. Where there is a river you can defend" over the sketches; 40/40 seeds pass, game unchanged; field 16.4 ms at 384². Owner approved the PNGs; fords max 5 a river; about 10,000 trees in 6c |
| 6c ✅ | **Rules on the new land:** the game moves to the 768 m valley (GRID 384): water, fords and mountains in every flow field and in the build rules; start with the keep's region plus 2 camp-free neighbours claimed, each with a free outpost; fog of war in the sim (revealed regions); save v8 (M7 took v7; owner: older saves start a new town for now); test and siege towns re-centred; the bot mayor retuned. | Tests pass (fog, start claims, crossing only at fords, old saves refused cleanly); `headless-raid` and `siege-check` as before or each change explained; `year-runner 20 5` passes; tick and field costs measured. | Opus 5.5 high | 🖥 PC (owner's call, 2026-12-14; planned ☁ Duet) (`milestones/6c-land-rules.md`): done 2026-12-14. 91 tests pass; raid outcomes explained (float rounding at 384); siege 12/12; squads 9/9; year runner 20/20 (avg 108.5 villagers, every town mines and arms); field 17 ms full, tick 0.25 ms avg / 11 ms worst at 400 raiders. Open: owner playtest, the final field change's year runner (owner: skip) |
| 6d ✅ | **The land's look:** the terrain mesh from the sim's heightfield (one source of height), river water, banks and fords, mountains (rock and snow), the view past the edge, woods, grass and rocks over 768 m, camera reach, far plane and haze, the fog of war drawn, the HUD hiding what fogged regions hold. | Browser check at 1280×800 in every season and at night; screenshot QA by a subagent; frame time measured (no optimizing; numbers for M13). Owner playtest: explore the valley as the general, claim across the river. | Opus 5.5 high | 🖥 PC only (`milestones/6d-land-look.md`): done 2026-12-14. Land from the sim's heights, flowing river with foam at fords, mountains that rise and fall (28–48 m), whole-valley zoom, tree LOD, dark fog veil; owner's playtest fixes (mountain shape, smooth shores, smaller stone outcrops) in a side session, year runner 20/20. Triangles 9.3–12.0 M → 4.0–5.8 M, GPU 0.46–0.66 ms. Open: owner playtest (explore as the general, cross a ford, claim across the river) |
| 6e | **Forester (owner, 2026-12-14):** a building whose workers plant new trees on empty ground in a circle round it, only in forest regions; a sapling can be felled after one season. | Headless tests: plants only on empty ground in forest regions, a sapling grows in one season, the count is capped; `year-runner 20 5` unchanged. Browser check: saplings and planted trees are drawn. Owner playtest: regrow a wood you felled or built over. | Opus 5.5 medium | ☁ build, 🖥 check (`milestones/6e-forester.md`) |
| 7 ☁✅ | **Army and squads:** barracks, recruiting with weapons and armour, three squad types, orders (move, hold, charge, man walls, guard gate), marching out to clear camps. Owner's ask (2026-12-14): **squads use tactics**: hold formation and spacing, keep a front line, archers stay behind it, flank and fall back when broken. | Headless squad-vs-raiders fights over seeds behave as expected; order controls checked in the browser. Owner playtest: clear a bandit camp and claim the region. | Opus 5.5 high | ☁ build (done 2026-12-14, `milestones/7-army.md`), 🖥 check open |
| 8 | **Raids and the siege director:** day and night raids on the frontier, scouts and the horn, siege engines (ram, ladders, siege tower, catapult), yearly escalation, the Great Siege win and the keep-fall loss. Owner's ask (2026-12-14): **raiders use tactics**: gather out of tower range before attacking, split to hit the gate and weak wall stretches at once, spread along a wall instead of crowding one tile, archers and torch-bearers hang back, retreat when the band breaks (see `milestones/3c-polish.md`, round 5). | Headless balance over seeds: the bot mayor wins some games and loses some on a target curve; siege engines each breach as designed. Also fix the M2 ram stall: a raid never ends while a ram survives out of tower reach (owner: leave it for M8; `milestones/2-siege-pathing.md`, open item 1). | Opus 5.5 high | ☁ cloud |
| 9 | **The general in the real game:** sieges with the general, respawn, calling nearby squads, hero power balance. | State hash test; balance runs unchanged without the general. Owner playtest: a full winter siege played half overhead, half as the general. | Opus 5.5 high | 🖥 PC only |
| 10 | **Saves, menus, HUD, settings:** autosave each season, versioned saves with migration tests, title and pause menus, build bar, resource bar, squad panel, first-time hints. | Save → load → identical state hash; an old-version save loads; UI checked at Neo size. | Sonnet 5.5 high | ☁ build, 🖥 check |
| 11 | **Art pass in the chosen look:** terrain, buildings, walls by stage of damage, units, siege engines, lanterns and torches at night. Model checks (floating parts, flicker) first. | Model checks pass; frame budget held; screenshot QA by a subagent. Owner playtest: a year from spring to siege. | Opus 5.5 high | 🖥 PC only |
| 12 | **Sound:** synthesized seasons ambience, horn, combat, crowd, building. | Levels measured from rendered WAVs. Owner listening pass with a list of what to report. | Sonnet 5.5 high | 🖥 PC only |
| 13 | **Polish and ship:** performance pass on the Neo (or the stand-in), tuning, credits screen, Firebase deploy (with the owner's OK). | 60 fps on the stand-in through a full siege; deployed. Owner playtest: classmates on school Macs. | Sonnet 5.5 high | 🖥 PC only |
| later | **Conquest mode:** its own planning session after v1. | | Opus 5.5 high | |

**Running Duet alongside the PC.** Duet needs the repo on GitHub, with M1 merged and pushed (pushing needs the owner's OK). After M1:
- M2 (pathing) and M5 (economy) can go to Duet at the same time, because they touch separate code.
- Meanwhile the PC does M3, which is rendering only.
- M4 waits for M2 to merge, because both touch units in the sim.
- M6 follows M5; 6b, 6c and 6d follow M6 in that order (6c needs 6b's land, 6d draws what 6c plays on). 6e follows 6d (both touch tree drawing). M7 follows 6c; M8 follows 6d and M7.
- Before each Duet run, the PC session writes the milestone notes, answers its questions and gives the one-line Duet prompt (`workflow.md` section 3b).

If a milestone looks bigger than one session when it starts, split it (for example M1 into 1a, the build grid and camera, and 1b, villagers and the raid).

## Owner playtests (oldest first)

- M1 (2026-12-13): build a wall ring with a gate and two towers, survive the day raid and the night raid. Report camera feel, wall placing, night readability.
- M2 (2026-12-13): leave a gap in a wall ring and watch a raid take it; close it and watch them breach; then damage one segment and watch the band switch to it (`__lanternfall.spawnRaid({size: 20, rams: 1})` adds a ram). Report whether they look smart or silly.
- M3 (2026-12-13): open `milestones/3-looks/index.html` and pick a look; optionally play `?look=pixel|pixel-fine|voxel|lowpoly` through a night raid. Report the pick and anything that reads badly.
- M3b–M3c (no sign-off recorded; later rounds were built from the owner's comments): pixel size, torches, raiders' look, valley, roads, seasons.
- M4 and 4b–4d: fight 10 raiders with each weapon (`milestones/4-general.md`); the last weapon round (bow aim, sword wrist, `milestones/4d-general-weapons.md`) has no sign-off.
- M5: play a town from the keep start (`milestones/5-economy.md`).
- Pending, whenever they arrive: re-measure frame times on a real MacBook Neo (`tools/crowd-bench.js`, `stats().gpuMs`), in Safari too.
