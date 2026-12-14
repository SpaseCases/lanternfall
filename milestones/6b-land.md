# Milestone 6b: Land first, the generator (🖥 PC)

Goal and done-when: `GAME_DESIGN.md` row 6b (`grep -n "^| 6b" GAME_DESIGN.md`). Follows M6 (`milestones/6-regions.md`). Then 6c (rules on the new land, `milestones/6c-land-rules.md`) and 6d (its look, `milestones/6d-land-look.md`).

## Why (owner, 2026-12-14, after playing M6)
"the regions themselves are far too small and you start out with a too small starting area and the map itself is too small." The owner also wanted fog of war ("hide some of the regions ... until discovered") and procedural generation.

## Answers already given (2026-12-14, re-plan session)
1. **Size: 768 m, about 16 regions** (384×384 tiles of 2 m; 9× today's area; regions about 180 m across). Days stay 150 s.
2. **Start: the keep's region plus 2 neighbours claimed** (6c builds this; 6b's generator must guarantee a good pair, see Checks).
3. **Fog of war: hide what you haven't explored** (6c state, 6d drawing). Revealed = your regions and their neighbours, plus any region the general walks into (squads too, M7). Revealed stays revealed. Raids may come out of the fog.
4. **Generation: land first, regions follow it.** Owner's words: "land first, region follows it. Include rivers and mountains. Split this into multiple sessions if this is going to be too big." So this milestone is the generator only. The game keeps the old valley until 6c.

## Question round for this milestone's start (one round, up to 4)
1. **Topology** (`game-design` `maps.md` §1: the owner picks from sketches before any coordinates). Starting sketches below. Redraw them as PNGs from a quick prototype if that reads better. Every seed varies within the chosen shape.
2. **Rivers:** one main river, sometimes with a short tributary (recommended), or always one, or two?
3. **Mountains:** cores impassable and unbuildable, foothills walkable but too steep to build on above a slope limit (recommended), or everything walkable but slow?
4. **Fords:** 3–5 per river, at least one on every shared border the river cuts (recommended), and bridges the player builds later (M7 or after)? Also: do two regions across a river count as neighbours (for claiming and the frontier) everywhere, or only where a ford joins them? Recommended: any shared border counts; the river shapes only paths.

```
A. River down the middle            B. River as the front line          C. Mountain basin
^^^^^^^^^^^^ pass ^^^^^^^^^^^^      ^^^^^^^^^^^^^^^^^ pass ^^^^^^^      ^^^^^^^^^ pass ^^^^^^^^^^^^^^
^^ Stagfell |~|  Oakholt    ^^      ^^ Stagfell   Oakholt     ^^      ^^^^ Stagfell   Oakholt ^^^^^
   Ashcrag  |~|  Greymead           ^^^   Ashcrag   Greymead          ^^  Ashcrag  ~~~  Greymead ^^
 ^^^  LANTERN=~  Wrenlea  ^^^          Thornwood  LANTERNHOLD           ^^   LANTERNHOLD ~~  Wrenlea ^^
   Thornwood|~|  Fenacre            ~~~~=~~~~~~~~~~~=~~~~~~~=~~~~       ^^  Thornwood    ~~~  Fenacre ^^
   Blackdlv |~=  Coldlea               Blackdelve   Fenacre             ^^^^ Blackdelve    ~~=~ ^^^^^^^^
      wild  |~|   wild                    wild   wild   wild                 wild gap      river gap
river from the ridge to the south;  river across the south third: raids  mountains ring the rim with 2-3
keep by a ford; mountain spurs on   from the south must cross a ford;    passes; raids only through passes
both flanks                         mountains north are the safe back    and the river's gap
```
`^` mountain, `~` river, `=` ford. Recommend **B**: the river becomes a natural front line with fords as gates, the north stays the safe back (M6's rule), and it plays best with the frontier rule. A gives a river splitting your own land; C is the most defensive and the least open.

## Read first
- `src/sim/valley.ts` (373 lines: sites, warped Voronoi, `joinFragments`, `interiorDepth`, `blur4`, kinds, camps, the land's lean), `src/sim/land.ts` (relief, forest density, rockiness; shared with the renderer), `src/sim/territory.ts` `valleyChecks`, `tools/map-render.ts`, `tools/png.ts`, `src/sim/config.ts` `VALLEY`.
- `src/render/city/terrain.ts` only to see what the renderer reads today (6d switches it).
- `DECISIONS.md` "M3c round 2" (relief without a sim height map: this milestone reverses it) and "M6".

## Plan (constraints that bite; decide the rest in the session)
- **One source of height, in `src/sim`.** A pure, seeded heightfield per tile (and finer if the renderer needs it in 6d, from the same functions). No trig, `exp` or `hypot`, the rule `valley.ts` follows, so every browser agrees. The renderer will read it in 6d; any relief left only in the renderer would put the drawn river and borders somewhere other than the paths.
- **Keep the keep at `GRID/2`.** The yard, the test town, `OLD_OFFSET` and the migrations assume it. Shape a guaranteed flat, dry vale around it (no river or mountain within the yard plus a margin). The keep's *region* can be any shape.
- **The river is a recipe, not a water simulation.** A seeded polyline from a source (the ridge or a mountain) to a wild edge, bending within limits, carved into the heightfield with banks. Fords are explicit tiles at chosen points. Flow simulation brings pits and dead ends and is hard to steer.
- **Mountains as massifs** placed by the seed (the north ridge stays, with its pass), cores marked impassable per the answer to question 3; foothills fade into the valley floor.
- **Regions cut along the land.** Place sites by rejection on flat, dry ground (not on rings), about 16 of them with minimum spacing. Then run a multi-source weighted flood from the sites over a cost field where river, steep and mountain tiles cost a lot, so borders land on ridges and rivers. Reuse `joinFragments` and `interiorDepth`. Mountain cores belong to no region (or to a "mountain" pseudo-region that can't be claimed): decide and record.
- **Kinds follow the land:** forest on mid slopes, hills and ore near mountains, meadow and fields on the river's flats. Keep the land's lean (woods and rocks per region, blurred) from M6.
- **Every feature its own seeded random** (`maps.md` §2): salts per feature (heights, ridge, massifs, river, fords, sites, kinds, camps, names), append-only, so retuning the river doesn't re-roll the sites.
- **Don't wire it into the game yet.** Build it beside `valley.ts`, at the size it's given; the game keeps `GRID = 128` and the old valley until 6c. That keeps the tests and raid hashes untouched and makes this milestone checkable on its own.
- **Write down the costs** early (owner: "Don't worry about optimization", so measure, don't fix): generation time at 384², one raider flow-field rebuild at 384² (about 1.83 ms at 128² today, so expect about 16 ms), and the sim tree count at today's density (1,800 → about 16,000; they sit in the save). Act only if something can't run at all.

## Checks (extend `valleyChecks` and `tools/map-render.ts`)
- Region count about 16 (record the range over 40 seeds); every region one connected piece; none below a minimum size; the adjacency graph connected.
- Every region reachable from the keep over passable land (walking, crossing water only at fords): a plain BFS over the passable tiles.
- The river runs unbroken from its source to a wild edge; every ford joins the two banks.
- The keep's vale: flat and dry within the yard and its margin.
- A safe back region exists (M6's mountain back), on every seed.
- **The start pair for 6c:** two camp-free neighbours of the keep's region, between them in reach of wood and stone, and at least one more camp-free region bordering those three to claim next.
- Every kind present; stone and ore within reach of the start land.
- `map-render` draws: relief shading, mountains, river, fords, regions by kind, borders, the start pair, camps, the safe back region, nodes as now. PNGs for seeds 1–6 into `milestones/6b-land/`.

## Done when
- The owner picked the topology from sketches.
- `map-render 1..40` at 768 m: every check passes; PNGs for 6 seeds approved by the owner.
- Tests pass, including the purity scan over the new module and the generator's checks over 24 seeds. The game itself is unchanged: `headless-raid 20 12` state hashes and `siege-check --quick` identical.
- The costs above are written in Result.
- No owner playtest in-game yet (the game doesn't use it); the PNG approval is this milestone's owner check.

## Progress log
(update after each step)
- **Question round answers (2026-12-14):** Topology: none of the three sketches; owner's words: "random and procedural. Where there is a river you can defend." Rivers: one, sometimes a tributary. Mountains: cores blocked, foothills walkable, no building above a slope limit. Fords: 3–5 per river, at least one on every border the river cuts; any shared border counts as neighbours (the river shapes only paths); player bridges later.
- **What "random" means here:** every seed picks its own layout: which rim sides are walled by mountains (and how far), where the pass is, which side the river guards, its source massif, course, bend and exit, the inland massifs, the tributary. Done in a canonical frame (river to the "south") turned and mirrored by the seed (8 ways), plus the shape noise. The generator outputs its own wild-edge mask (not `isWildEdge`).
- **What "a river you can defend" means here (checks):** with fords and mountain cores blocked, at least 35% of the wild edge is cut off from the keep by the river (fords are the only way in from that side); and the river touches the start land or a region bordering it.
- Baselines saved before any change: `headless-raid 20 12` and `siege-check --quick` output (scratchpad), to diff at the end.
- Built `src/sim/landgen.ts` (plan, mountains, heights, rivers, flags, the turn into the seed's frame), `src/sim/landRegions.ts` (sites, weighted flood, merges, kinds, lean, woods/rocks preview, fords, start pair, camps), `src/sim/landChecks.ts`, `tools/land-render.ts` and `map-render --land`. Exported `eroded` (land.ts) and `MinHeap` (field.ts), no behaviour change.
- Round 1 problems and fixes: (1) the river could be walked round at its spring, so it cut off 0% of the wild edge: the spring now sits inside a mountain core (the source massif straddles the map edge; the bend river starts inside the back rim) and the gorge only opens 14 tiles below it. (2) Mountains read as small blobs: rim depth 24–40 → 36–58 tiles, massif radius 20–34 → 30–48. (3) A long river borders 5–11 region pairs (median 7, measured over 40 seeds on the final code), so "a ford on every border" and "3–5 fords" can't both hold: kept 3–5 (the number the owner chose), one ford in the middle of each of the longest borders, at least 30 tiles apart; a border past the fifth shares a ford with its neighbours (any shared border counts for claiming anyway). **Tell the owner.** (4) Two seeds of 40 had too little stone in the start land: a hills region now always borders the keep's on its own bank (kinds swap if needed), and the start pair weighs stone double. (5) A ring showed round the keep's flattened vale: a wider blend.
- A tributary from an inland mountain can be walked round, so its ford is a shortcut; the "ford joins two banks" check accepts that for tributaries when the ford spans the water.

## Result
Built 2026-12-14, all checks pass; **waiting on the owner's PNG approval** (seeds 1–6 and 27 in `milestones/6b-land/`).

- **Layouts (40 seeds):** across 14, across + tributary 13, bend 10, bend + tributary 3; all 4 turns and both mirrors. "Across": the river rises in a massif on one flank and crosses in front of the keep to the far flank. "Bend": it comes down a flank from the back mountains and turns across the front (an L that guards two sides). Each seed also picks rim depth, how far the mountains wrap down each flank, the pass, 1–3 inland massifs, the river's distance (62–100 tiles), tilt, bow and meanders.
- **Checks over 40 seeds (`node tools/map-render.ts 1-40 --land --no-png`):** all pass. Regions 15–17 (smallest 2,895, largest about 20,000 tiles = the keep's); main-river fords 5 on every seed (3–5 allowed); the river cuts off 56–98% of the wild edge (want ≥ 35%); mountains 9–20% of the map.
- **Tests:** `test/land.test.ts` (24 seeds through the checks, determinism, layout variety, no trig/exp/hypot/pow/sqrt/`**` in the three modules); full `npm test` and `npm run typecheck` pass. **The game is unchanged:** `headless-raid 20 12` and `siege-check --quick` output identical to the baseline.
- **Costs (for M13, not optimized):** generation 170–480 ms per seed (avg about 210 over 40, about 290 cold); one raider flow field at 384² **16.4 ms** vs 2.0 ms at 128² (median of 7, seed 1, walkable tiles only); trees at today's density about **17,800** (today 1,800; 6c may want fewer); the land's arrays about 4.6 MB (bias is 2.4 MB of it).
- **Decisions:** mountain cores belong to no region (`NO_REGION` 255); foothills belong to regions, walkable, unbuildable above slope 0.6 (`STEEP`); fords are water tiles with `FORD` set (walkable, not buildable); the wild edge is every walkable map-edge tile (`WILD`), so the pass and the open flanks; heights in metres per tile from the sim (6d draws them).
- **Owner check:** look at the 7 PNGs (legend at the top of `tools/land-render.ts`): blue borders = start pair, cyan = next claim, green number = a safe back region, red cross = camp, red rim = wild edge, tan bars = fords.

## Open questions for 6c
- Fords: the owner chose "3–5 per river, at least one on every border the river cuts", but the main river borders 5–11 pairs (median 7), so 6b keeps 5 and lets far borders share. `LAND.fordEveryBorder = true` gives one per border instead (5–11 fords; `milestones/6b-land/every-border/land-seed1.png`, 8 fords). Asked at the end of 6b.
- Trees: about 17,800 at today's density. Keep, or thin to about 10,000 for the save size and tick cost?
- Migrated v6 towns sit on land the new generator didn't plan for: shift them 128 tiles in (the keep stays at `GRID/2`). Their buildings can cover the whole old 256 m valley, so some may land on the river or a mountain: recommended, refund those buildings at load (a note in the HUD), rather than bending the generator round old towns.
- Scripted test and siege towns (`territory: false`) should ignore water and mountains, like they ignore regions, so `headless-raid` and `siege-check` stay comparable.
- M6's open question (claimed regions with no outpost can never be lost): the 2 starting neighbours get free finished outposts; give migrated regions the same.
