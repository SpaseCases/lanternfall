# Milestone 7i: Lights and night sight (☁ Duet, 📷 sends screenshots) · built 2026-12-20

Notes written by Duet with 7f (2026-12-20), from `GAME_DESIGN.md` row 7i. Goal and done-when: the row. 7h comes first in number but waits for the PC's horses (7g), so 7i is the next one Duet can build.

## Where things stand
- **The sim has no light.** Night is only `isNight(tick)` in `clock.ts`; raids store `night` and the log says "carrying torches in the dark", nothing more. Towers (`TOWER.range` 20 m) and archer squads (`SQUAD.archer.range` 22 m) shoot just as far at midnight as at noon.
- **Lights are render only** (`src/render/nightLights.ts`, round 5): lanterns on buildings, lantern posts by roads (`townProps.ts`, placed by hash) and raiders' torches get a pool of real point lights by quality (none, 6 or 12) and cheap ground pools for the rest. Nothing a player places, and nothing the sim can read.
- **7f:** the first raid is by day (autumn of year 1); the first night raid is the next day at 22:00. Towers can be built from the camp.

## Rules (proposed)
- **A light is a sim thing.** A small `light` building (1 tile, wood) the player places, and torches that come with walls, gates and towers (a gate and a tower always carry one; a wall tile every few tiles, or one you add). Each lights a circle (about 8 m for a torch, 10 m for a lamp post); the lit tiles are a mask rebuilt when lights change, like the flow fields.
- **Villagers add lights** by houses and roads on their own (a lamp post by every few houses, along roads), never on blocked ground (water off fords, mountain cores, under buildings or roads' own tiles), and they keep them in oil or wood as upkeep.
- **Range falls in the dark:** at night a tower or archer aims only at raiders standing on lit tiles, or within a short "dark" range (about 8 m); raiders' own torches light them a little (so torch-bearers are easier to hit). By day nothing changes.
- **The render follows the sim:** the existing night lights draw from the sim's lights plus raiders' torches, so what you see lit is what your archers can see.
- **Save version bump.**

## Checks
- Tests: lit tiles round each kind of light; villagers never light blocked ground; range by day unchanged; at night a raider in the dark is ignored past the dark range and shot once it steps into light.
- Night raids over 20 seeds, lit against unlit (a tool like `headless-raid --night` with and without lights): lit towns lose less wall and kill more.
- `headless-raid` by day and `siege-check` keep their outcomes; `year-runner 20 5` still passes (the bot places a few lights).
- Night frame time held at each quality (software can't measure it: said plainly if there is no browser).
- 📷 a walled town at night from above and from the street; a torch on a wall, a gate and a tower close up; the same raid lit and unlit.

## Questions (answered: owner, 2026-12-20, "Go with all four")
1. **What does a light cost and burn?** Recommended: a torch on a wall 1 wood, a lamp post 4 wood; the town burns 1 firewood a night for every 10 lights.
2. **How blind is the dark?** Recommended: unlit, towers and archers shoot only to 8 m (from 20–22 m); lit, full range.
3. **Do villagers light the town by themselves?** Recommended: yes, a lamp post by every 4 houses and every 12 tiles of road, inside your land only.
4. **Can raiders put lights out?** Recommended: not in 7i (M8's tactics can add it); a light on a wall falls with that wall tile.

## Built (2026-12-20, branch `m7i-lights`)
- **Lights are in the sim** (`src/sim/lights.ts`). Each finished light lights a circle of tiles (`LIGHT.radius`, tiles of 2 m): a wall torch, a gate or a tower 4 (8 m), a lamp post 5 (10 m), a house 2 (its door lantern), the main building 6 (at every level, also while it is raised). The keep, houses, gates and towers light themselves for free; lamp posts and wall torches are the paid ones. `litMask` is the lit tiles, cached until a light changes; `isLit(x, z)` is lit ground or within 4 m of a raider's torch (the sim decides who carries one now: `carriesTorch`, the same raiders as before, and only at night).
- **Night sight (answer 2):** towers and archer squads pick a target at night only if it is within 8 m (`LIGHT.darkRange`) or stands in light (`canSee`). By day nothing changed (day raids and the siege check match `main` exactly).
- **Costs (answer 1):** a wall torch is 1 wood (tool K: click a wall to put one on or take it off); a lamp post is 4 wood (tool L, 1 tile, 3 builder-seconds). At dusk the town burns `ceil(paid lights / 10)` wood; short of it, the paid lights stay dark that night and the log says so.
- **Villagers' lamps (answer 3):** one lamp post for every 4 finished houses and every 12 road tiles in your land (`lampsWanted`); one site at a time, beside a house first, then beside the roads nearest the main building, at least 7 tiles from another lamp, only where a lamp could be built (`buildProblem`, so never on water, mountain, deposits, roads or another building, and only in claimed land). **Two additions from the year runner** (see Results): they wait for a hall and 4 houses, go up only in spring and summer, and only with 100 wood spare beyond the next level's wood and the wood stores at least half full; and a lamp post gives way to a building, wall or road put over it, and villagers walk past its tile.
- **Raiders can't put lights out (answer 4);** a wall torch is part of its wall tile and falls with it.
- **Drawn:** the lamp post (stone foot, post and a hanging lamp on an arm) and the wall torch (pole and iron cresset) in `buildings.ts`; the town view draws their light only while they burn (`lightsOut`). The render-only road lantern posts (`townProps.ts`) are gone, since they showed light the sim didn't count; the villagers' lamp posts take their place.
- **Save v13** (`torch` on buildings, `lightRev`, `lightsOut`); v12 → v13 migration with a test.
- Dev hook `__lanternfall.lights()` (sources, paid, out, lit tiles); `headless-raid --lit`; `tools/night-preview.ts`.

## Results
- `npm test`: 139 pass (10 new in `test/lights.test.ts`); typecheck and build clean.
- `headless-raid 20 12` by day and `siege-check 8 40 --quick`: the same outcomes as `main` on every seed (12/12 as expected).
- **Night raids over 20 seeds, the test town (2 towers inside the ring):** raid of 12: keep hp after the raid 715 on `main`, 691 dark, 710 with a torch on every 4th ring wall; all 20 survive in each. Raid of 24: the keep falls on 19 of 20 in all three. The effect is small in this town because its towers stand 2 tiles inside the wall, so most of the fight is within 8 m anyway; the dark mostly costs the shots at raiders crossing the open ground. In the night-raid render, at the same moment 7 raiders are in a tower's reach: 4 can be seen in the dark town, 6 with the torches.
- **Year runner 20 × 5: PASS.** 20/20 towns lost nobody to hunger, and 20/20 raised their camp to a keep (days 29–39; before 7i 28–38). Average 106 villagers after 5 years (110 before 7i); 4–52 lamp posts per town. Getting there took three rounds: with the plain rules bot towns grew half as big (the lamps took the first days' wood and their sites held the mayor back); then the lamps' tiles crowded the mayor's building spots and slowed walking; last, the poorest town (seed 6) was a day late to its keep, so lamps now go up only in spring and summer, from wood spare beyond the next level's cost, with the wood stores at least half full.
- **Frame time:** no browser here, so not measured. The number of point lights is fixed by quality (none, 6 or 12, `nightLights.ts`) and every other light is one instanced ground pool, so more lamps cost only those pools and their glow; the villagers put up 1 lamp per 12 road tiles and per 4 houses, where the old road posts stood by about 1 road tile in 4, so a town draws fewer night lights than before. The PC's 8b look checks night frame time at each quality.
- 📷 `milestones/7i-shots/` (software renders, not the game's real look): `night-above.png`, `night-street.png`, `night-close.png`, `night-raid.png`.
