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

## Result

## Open questions for 6c
- Migrated v6 towns sit on land the new generator didn't plan for: shift them 128 tiles in (the keep stays at `GRID/2`). Their buildings can cover the whole old 256 m valley, so some may land on the river or a mountain: recommended, refund those buildings at load (a note in the HUD), rather than bending the generator round old towns.
- Scripted test and siege towns (`territory: false`) should ignore water and mountains, like they ignore regions, so `headless-raid` and `siege-check` stay comparable.
- M6's open question (claimed regions with no outpost can never be lost): the 2 starting neighbours get free finished outposts; give migrated regions the same.
