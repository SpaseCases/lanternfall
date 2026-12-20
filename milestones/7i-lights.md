# Milestone 7i: Lights and night sight (☁ Duet, 📷 sends screenshots)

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

## Questions (each has a recommended answer; silence keeps it)
1. **What does a light cost and burn?** Recommended: a torch on a wall 1 wood, a lamp post 4 wood; the town burns 1 firewood a night for every 10 lights.
2. **How blind is the dark?** Recommended: unlit, towers and archers shoot only to 8 m (from 20–22 m); lit, full range.
3. **Do villagers light the town by themselves?** Recommended: yes, a lamp post by every 4 houses and every 12 tiles of road, inside your land only.
4. **Can raiders put lights out?** Recommended: not in 7i (M8's tactics can add it); a light on a wall falls with that wall tile.
