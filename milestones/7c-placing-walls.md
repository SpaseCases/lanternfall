# Milestone 7c: Placing, walls, gates, roads (☁ Duet, 📷)

Notes written by Duet with 6e (2026-12-19), from `GAME_DESIGN.md` row 7c, `DECISIONS.md` (2026-12-16) and `FEEDBACK.md`. Goal and done-when: the row. Screenshots to send when done: the row's list.

## Owner's words (2026-12-16)
- "choose either wood or stone walls, fix the walls connecting"; "wodden walls more simple, like painted logs next to each other" (read as *pointed* logs, a palisade: 7c confirms).
- "Be able to build gates"; in the question round: "have road building make gates".
- "Make roads not automatic".
- "Fix the placing grid, it's very confusing".
- Walls and gates upgrade in place (main building 7f, houses 9g).

## Where things stand
- **Placing:** grid lines over the whole valley (`src/render/scene.ts`), the ghost is a plain box (`src/game/buildTool.ts`), and buildings can't be turned: `townView.ts` turns each one by a hash of its id, so the door faces anywhere.
- **Walls:** one kind, `wall` (2 wood, 400 hp), drawn as stone. A drag at an angle steps diagonally (`lineTiles` in `grid.ts`), but `townView.ts` only draws arms to the 4 straight neighbours (`DIRS`), so angled runs show gaps. Only the drawing is wrong: raiders can't squeeze through.
- **Gates:** `gate` (key 0, 8 wood, 600 hp) is placed on a wall tile. Villagers pass (`field.ts` villager fields), raiders never do: to them a gate is a wall to break; the test ram is the one attacker that heads for gates. There's no open or closed state.
- **Roads:** hand-drawn roads (`src/sim/roads.ts`) are free and speed villagers. The "automatic roads" are `src/render/city/ground.ts` painting a worn dirt path from every building and gate to the keep; the forest also clears trees under them (render-only, `bare`). 6e's planted trees are already drawn on worn ground.

## Rules (proposed)
- **Grid lines only near the mouse** (a few tiles round the ghost), fading out. The ghost is a see-through copy of the real model, green or red, turned with a key; the sim stores the turn (`Building.turn`, 0–3), so doors face where the player put them and `townView` stops hashing turns.
- **Two wall kinds:** a log palisade (wood, quick, weaker) and a stone wall (stone, stronger, slower). A built palisade upgrades to stone in place: the run keeps its tiles, raiders keep pathing as now. Gates upgrade to a gatehouse: stone and more hp, with no archers of its own, so M8's raid balance isn't moved here.
- **Diagonal runs join:** arms toward the 4 diagonal neighbours too, so a wall drawn at any angle reads as closed; a test draws walls at every angle and checks for gaps.
- **Gates open and close** (see question 1), drawn open or closed.
- **A road dragged across a wall makes a gate** there (see question 3).
- **The painted dirt paths go.** Only hand-drawn roads show; `ground.ts` keeps its grass, meadows and tufts. The forest's `bare` clearing goes with the paths.
- Save version bump (new building fields: turn, wall kind, gate state). Older saves are refused cleanly while the owner's rule holds.

## Checks
- Tests: turning (the footprint and door follow the turn), wall kinds and the upgrade, gates open and closed (who passes), the road-makes-a-gate rule, no gaps in walls drawn at every angle.
- `siege-check` and `headless-raid` as before or the change explained (open gates may move them: question 1).
- Screenshots (row 7c's list), in `milestones/7c-shots/`, from the real game if the cloud computer has a browser, else software-rendered sheets said plainly.

## Questions (each has a recommended answer; silence keeps it)
1. **Open gates and raiders.** Should an open gate let raiders in? Recommended: yes. Gates stand open in peace (villagers and squads pass), close by themselves when raiders come within a set distance, and open again when they're gone; a button holds one open or shut. Raiders then go for a closed gate like a wall, and an open one is a way in. This changes raids, so `headless-raid` and `siege-check` get rerun and explained.
2. **Wall kinds and costs.** Recommended: palisade 2 wood, 250 hp, quick to build; stone wall 3 stone, 600 hp; upgrade a palisade for the stone. Every wall stays 1 tile thick.
3. **Road across a wall.** Recommended: a road dragged across an existing wall leaves a gate on that tile and charges the gate's cost (shown on the road's ghost); a wall dragged across a road leaves a gate where they cross. With too little wood, that tile stays wall and the ghost says why.
4. **The turn key.** Q and E turn the camera and R draws roads, so: Recommended **Z** turns the ghost 90° (and the mouse wheel stays zoom). The last turn is kept for the next building of that kind.
