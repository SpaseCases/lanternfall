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

## Owner's answers (2026-12-19): "Go with all four"
All four recommended answers stand: gates open in peace and shut by themselves when raiders come near (a button holds one open or shut); palisade 2 wood, 250 hp, stone wall 3 stone, 600 hp, upgraded in place, 1 tile thick; a road dragged across a wall leaves a gate for 8 wood (no wood: the tile stays wall and the ghost says why), a wall dragged across a road leaves a gate; Z turns the ghost 90° and the last turn is kept per kind.

## Status: built (Duet, 2026-12-20)
Built on branch `m7c-placing-walls`. Save version 10 (older saves start a new town).

### What was built
- **Placing:** grid lines fade out 5–13 tiles from the ghost (`uGridFocus` in `scene.ts`). The ghost is a see-through copy of the real model (green, red, or yellow for a gate a road will leave), turned with **Z**; the sim stores `Building.turn` (0–3) and the last turn is kept per tool. Houses pick their variant as before.
- **Two wall kinds:** `wall` with `grade` 0 is the palisade (key 9 "Palisade", 2 wood, 250 hp, pointed logs), grade 1 the stone wall (new key **V** "Stone wall", 3 stone, 600 hp). Dragging the stone tool over a palisade upgrades it in place (hp keeps its share); demolishing a stone wall refunds stone. One tile thick.
- **Diagonal runs join:** `wallLinks` (`townView.ts`) adds a diagonal arm when both tiles between are empty; the core turns along the run and gentle bends get no pier, so 45° and shallow runs read as one wall.
- **Gates:** a gate is `open` or shut. In peace it stands open; it shuts by itself when a raider comes within 64 m (checked twice a second, `GATE`) and opens again past 80 m, and never shuts on a raider standing in the gateway. The gate panel (click a gate) holds it open, holds it shut, or leaves it to itself. An open gate costs raiders a plain step (`STEP_COST`), is no target and lets rams roll through; a shut one is a wall to break, as before. The gate tool on a timber gate builds it into a **gatehouse** (12 stone, 1000 hp), drawn with stone towers and doors.
- **Roads and walls:** a road dragged across a wall leaves a gate there for 8 wood (the road's ghost shows it in yellow and the cost; without the wood the tile stays wall and the ghost says so); a wall dragged across a road leaves a gate where they cross (`wallSteps`, `roadGateTiles` in `walls.ts`).
- **The painted dirt paths are gone** (`ground.ts`); only the keep's trodden square and hand-drawn roads show.

### Checks
- `npm test`: 113 pass (13 new in `test/walls.test.ts`: turning, wall kinds and costs, upgrade and refund, gatehouse, gates shutting and opening, holds, never shutting on a raider, open vs shut cost, a ram through a held-open gate vs a held-shut one, the test town's gate shutting in a raid, road-makes-gate with and without wood, wall-across-road, no gaps at every 5°, diagonal and corner arms). `npm run typecheck` and `npm run build` pass.
- `headless-raid` (day, 12 raiders, 20 seeds): every seed holds, 12/12 killed, 1 wall lost. Wall damage 258 avg (was 408), keep hp 811 (was 855). Night: damage 271 (423), keep 715 (760). Why it moved: the palisade has 250 hp instead of 400, so the band breaks through a section sooner and spends less damage on walls before reaching the keep.
- `siege-check`: all runs as expected. The band reaches the keep a little sooner (closed 42.7 s, was 45.0; double ring 48.3, was 52.3) for the same reason; rams 12/12 as expected (the gate shuts as the ram comes near); field rebuild at 384² about 37 ms; sim tick with 400 raiders 0.58 ms.
- `year-runner 20 5`: 20/20 pass, the same averages as on main (villagers 108.7, hungry mornings 1.3, food 1213.8, weapons 26.8, gold 1612.7). Raids are off there, so walls and gates don't touch it.
- **Screenshots:** no browser in the cloud computer, so `node tools/wall-preview.ts` renders them in software (flat shading, not the game's real look) into `milestones/7c-shots/`: `walls-palisade.jpg` and `walls-stone.jpg` (straight, 45°, shallow and corner runs, close up and from above), `gates.jpg` (timber gate open and shut, gatehouse open and shut), `road-gate.jpg` (a road through a palisade), `ghost.jpg` (a house allowed, turned with Z, blocked; palisade and stone drag ghosts), `ghost-road.jpg` (a road drag over a wall, the gate it will leave in yellow).

### Left for the PC (7d's short look)
- In a browser: the ghost's see-through look and the grid fade, Z turning, the gate panel, gates opening and shutting in a raid, frame time with a long stone wall.
- Owner playtest: wall in a camp with a road through it.

## Round 2 (owner, 2026-12-20): straight walls
Owner, on the renders: "I don't like how the walls stagger and don't line up, make it so either they are straight or they merge well. The diagonal walls are the worst but it's an issue with all of them. Both stone and wood. Straight diagonal walls."
- **Walls are drawn as straight runs, not tile by tile** (`src/render/wallRuns.ts`). Wall tiles are joined into chains, each chain is straightened into as few lines as pass within 0.75 tiles of every tile (so a shallow or 45° drag, or a hand-laid staircase, is one straight wall), and each line is laid with one-metre spans (`wallSpanA/B/C`, `wallSpanPlain`, `palisadeSpanA/B`) stretched by at most a third to fit exactly. Piers stand at ends, junctions and turns sharper than 35°; gentler turns are a mitred join (stone) or a post (palisade). Spans stop at a gate's edge and run into a tower's drum. Footings follow the spans on slopes.
- The build ghost and `wall-preview` draw from the same function, so the ghost is the wall you'll get.
- Render-only: the sim, hp, costs and pathing didn't change. `headless-raid` gives the same numbers as round 1; 116 tests pass (3 new: every 5° in both materials is one straight line of abutting spans with a pier at each end; a staircase is one line while a corner and a square ring keep their piers; spans stop at gates and towers).
- Shots: `walls-palisade-before-after.jpg`, `walls-stone-before-after.jpg` (round 1 left, round 2 right: from above, 45°, a shallow slope, a corner), the redone sheets, and `town-walls.jpg` (the test town's ring with its towers and gate).
- Trade: a straightened line can pass up to 1.5 m from a tile's centre, so on a staircase a raider hitting a wall tile may stand a little off the drawn face.

## Round 3 (owner, 2026-12-20): a better wood gate, towers on walls, lookout towers
Owner: "Make the wood gate in the wood wall look a little better"; "make it so you can place towers on the walls that people can stand on, you clip them on to corners or any segment you want" ("I don't know if you do it here or later"); "There should also be wooden archers towers that look more like fire lookouts that you can place anywhere, but there should be ones that click into the walls".
- **The timber gate** (`gateTimber`, `gateLeaves` in `buildings.ts`): the old lintel log was drawn off-centre (it stuck out to one side) and the leaves were thin boards. Now: banded gate posts with the wall's end logs tight against them, a centred lintel with knee braces, a little shingled gable roof over the passage with a painted shield, a lantern on a bracket each side (the night lights moved onto them), and leaves of pointed planks rising to a peak, strap hinges and studs outside, ledges and a Z brace inside, barred when shut, the bar leant on a post when open. The right leaf is the left one mirrored, so both show their straps on the same face. Look only.
- **Towers clip onto walls:** the tower tool now takes any wall tile (corner, straight or 45° run) the way the gate tool does: the tower replaces that segment for its own cost (20 wood, 10 stone; the segment isn't refunded, as with a gate) and the walls run into it. Not on a gate, house or other building. A free tile works as before.
- **Three tower looks, by what's beside it** (`towerLook` in `wallRuns.ts`, used by the town view and the ghost): alone, a **wooden fire lookout** (`towerLookout`); among palisades, a **log watchtower** (`towerTimber`); with stone beside it, the **stone tower**, a quarter wider in a stone wall. The test town's ring is palisade, so its towers now draw as log watchtowers; free-standing towers in the siege layouts draw as lookouts. Same hp, cost and arrows for all three.
- **Standing on towers is 7j** (`milestones/7j-on-the-walls.md`, a new row before M8): it needs a height layer in the sim (ladders, out of sword reach, range from height), which M8's ladders and siege towers also need. The 7j notes ask five questions, including whether wooden towers should cost wood only.
- Checks: 118 tests pass (2 new: towers clip onto straight, corner and 45° wall tiles and pay their cost, not onto a gate or house, and spans meet each tower without running into it; the three looks). `headless-raid` day and night, `siege-check` and `year-runner 20 5` give the same numbers as round 1 (no test town places a tower on a wall).
- Shots: `gate-wood-before-after.jpg`, `gate-wood.jpg`, `towers-palisade.jpg`, `towers-stone.jpg` (a tower on a straight run, a corner and a 45° run, and from above), `tower-lookout.jpg`, and the redone sheets.

## Round 4 (owner, 2026-12-20): a square stone tower, no roof on the wood gate
Owner (with a reference picture of a square stone wall tower with a corbelled, crenellated top and cross arrow slits): "Make the stone in wall towers more like this, so you can see where the archers are when you paste them"; "Also get the triangle roof off of the top of the wood gates".
- **The stone wall tower** is a new model, `towerWall` in `buildings.ts`: a square tower 2.3 m across rising above the wall, a battered plinth, ashlar faces, two cross arrow loops per face, a row of corbels with dark arches between them carrying an overhanging parapet, four merlons a side with caps, a stone floor with a timber hatch and a flag. The open top is where the archers stand, so it reads from overhead. `towerLook` now returns the model and a turn: on a run that only has 45° neighbours the tower turns π/4 so its faces meet the wall square. The round drum (`tower`) is no longer used by towers; it stays in `MODELS`.
- **The wood gate has no roof:** the gable, barge boards and shield came off; the shield now hangs on the lintel, both faces. Posts, braces, lanterns and leaves are as in round 3.
- Look only. Checks: 118 tests pass, typecheck OK, `headless-raid` gives the same numbers.
- Shots: `towers-stone-before-after.jpg` (round 3's drum vs the square tower), `gate-wood-roof-off.jpg`, and the redone `towers-stone.jpg`, `gate-wood.jpg` and sheets.
